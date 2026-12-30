-- Academy | PostgreSQL schema for a new, empty database
-- Use a migration owner and a separate trusted API role. Never give a browser SQL credentials.
-- Role checks on the API are mandatory. Actor IDs below must come from an authenticated session.
-- All amounts are in INR. Timestamps are instants. Paid terms use the Asia/Kolkata calendar.
BEGIN;
CREATE SCHEMA academy;
SET LOCAL search_path = academy, pg_catalog;

-- @People
-- One account for every person. Both portals use the same identity and contact details.
-- The identity service owns password changes, two-factor secrets, recovery and sessions. Deactivate former users.
CREATE TABLE users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  auth_subject text NOT NULL UNIQUE, -- Stable identity provider ID
  username text NOT NULL,
  email text NOT NULL,
  full_name text NOT NULL,
  phone text,
  photo_key text,
  preferences jsonb NOT NULL DEFAULT '{}', -- Notification and display preferences only
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (btrim(username) <> '' AND btrim(email) <> '')
);
CREATE UNIQUE INDEX users_username_ci ON users (lower(btrim(username)));
CREATE UNIQUE INDEX users_email_ci ON users (lower(btrim(email)));

-- One student profile per learner. A student number identifies the person across courses.
-- Create with the account. The wallet starts at ₹1,00,000 in the practice_balances view. Keep this row after expiry.
CREATE TABLE students (
  user_id bigint PRIMARY KEY REFERENCES users(id),
  student_no text NOT NULL UNIQUE,
  city text,
  joined_on date NOT NULL DEFAULT CURRENT_DATE,
  admin_notes text -- Staff only
);

-- One staff profile covers teaching, administration or both. A second login would split the same person's history.
-- Only an admin can change role flags. End active teaching assignments before removing the trainer role.
CREATE TABLE staff (
  user_id bigint PRIMARY KEY REFERENCES users(id),
  staff_no text NOT NULL UNIQUE,
  is_admin boolean NOT NULL DEFAULT false,
  is_trainer boolean NOT NULL DEFAULT false,
  headline text,
  biography text,
  expertise text[] NOT NULL DEFAULT '{}',
  qualifications text,
  experience text,
  portfolio jsonb NOT NULL DEFAULT '{}',
  monthly_goals jsonb NOT NULL DEFAULT '{}',
  CHECK (is_admin OR is_trainer)
);

-- @Courses
-- Each free or paid course has its own approval and publication record.
-- A trainer can draft. An active admin can approve their own submission. Require a trainer before publication and archive used courses.
CREATE TABLE courses (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title text NOT NULL,
  category text,
  tags text[] NOT NULL DEFAULT '{}',
  description text,
  thumbnail_key text,
  is_paid boolean NOT NULL,
  author_id bigint NOT NULL REFERENCES staff(user_id),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','approved','rejected','archived')),
  approved_by bigint REFERENCES staff(user_id),
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)),
  CHECK (published_at IS NULL OR status IN ('approved','archived'))
);

-- A trainer can teach several courses and a course can have several trainers. Every batch inherits these links.
-- Admins assign trainers here. Mark a link inactive to keep old class records. Check current roles and active links for practical training.
CREATE TABLE course_trainers (
  course_id bigint NOT NULL REFERENCES courses(id),
  trainer_id bigint NOT NULL REFERENCES staff(user_id),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (course_id, trainer_id)
);

-- Each numbered batch belongs to one course. It supplies the roster for batch-specific classes.
-- The enrolment function opens the next batch only when all earlier seats are occupied. Never store a teacher on a batch.
CREATE TABLE batches (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id bigint NOT NULL REFERENCES courses(id),
  batch_no integer NOT NULL CHECK (batch_no > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, batch_no),
  UNIQUE (course_id, id)
);

-- A student's course membership, batch seat and optional course review share one record.
-- Expiry leaves the seat intact. Admins can block access while retaining the seat, or withdraw a learner and release it. Reuse this row on return.
CREATE TABLE enrolments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id bigint NOT NULL REFERENCES students(user_id),
  course_id bigint NOT NULL REFERENCES courses(id),
  batch_id bigint,
  seat_no smallint CHECK (seat_no BETWEEN 1 AND 20),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','withdrawn')),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  review_text text,
  review_visible boolean NOT NULL DEFAULT false,
  UNIQUE (student_id, course_id),
  UNIQUE (batch_id, seat_no),
  FOREIGN KEY (course_id, batch_id) REFERENCES batches(course_id, id),
  CHECK ((status = 'withdrawn' AND batch_id IS NULL AND seat_no IS NULL)
      OR (status <> 'withdrawn' AND batch_id IS NOT NULL AND seat_no IS NOT NULL))
);

-- @Teaching
-- Lessons store the ordered course outline, module heading and private reference for each video.
-- Assigned trainers edit drafts. Publish approved lessons and preserve lessons that have progress. Group by module_no.
CREATE TABLE lessons (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id bigint NOT NULL REFERENCES courses(id),
  module_no integer NOT NULL CHECK (module_no > 0),
  module_title text NOT NULL,
  lesson_no integer NOT NULL CHECK (lesson_no > 0),
  title text NOT NULL,
  body text,
  video_key text, -- Private reference to external storage
  duration_seconds integer CHECK (duration_seconds >= 0),
  required boolean NOT NULL DEFAULT true,
  comments_enabled boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','published','archived','rejected')),
  UNIQUE (course_id, module_no, lesson_no),
  UNIQUE (course_id, id)
);

-- Playback position, private notes, checklist and completion vary by learner and lesson.
-- Learners update their own progress. Validate completion and access on the server. Keep notes private after expiry.
CREATE TABLE lesson_progress (
  student_id bigint NOT NULL,
  course_id bigint NOT NULL,
  lesson_id bigint NOT NULL,
  position_seconds integer NOT NULL DEFAULT 0 CHECK (position_seconds >= 0),
  notes text,
  checklist jsonb NOT NULL DEFAULT '{}',
  understood boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, lesson_id),
  FOREIGN KEY (student_id, course_id) REFERENCES enrolments(student_id, course_id),
  FOREIGN KEY (course_id, lesson_id) REFERENCES lessons(course_id, id)
);

-- A scheduled class has a host from the course team and can target one batch or the whole course.
-- Recheck trainer assignment at start and join. Cancel a scheduled class without deleting past attendance.
CREATE TABLE classes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id bigint NOT NULL,
  trainer_id bigint NOT NULL,
  batch_id bigint, -- Empty for the entire course
  title text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  meeting_ref text,
  options jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('draft','pending','scheduled','live','completed','cancelled')),
  UNIQUE (course_id, id),
  FOREIGN KEY (course_id, trainer_id) REFERENCES course_trainers(course_id, trainer_id),
  FOREIGN KEY (course_id, batch_id) REFERENCES batches(course_id, id),
  CHECK (starts_at < ends_at)
);

-- One row per student per class supports attendance reports and corrections.
-- Record the intended roster before class. Verify batch membership when adding it and log manual corrections.
CREATE TABLE attendance (
  class_id bigint NOT NULL,
  course_id bigint NOT NULL,
  student_id bigint NOT NULL,
  status text NOT NULL CHECK (status IN ('expected','present','late','absent','excused')),
  joined_at timestamptz,
  left_at timestamptz,
  minutes_attended integer CHECK (minutes_attended >= 0),
  PRIMARY KEY (class_id, student_id),
  FOREIGN KEY (course_id, class_id) REFERENCES classes(course_id, id),
  FOREIGN KEY (student_id, course_id) REFERENCES enrolments(student_id, course_id),
  CHECK (left_at >= joined_at)
);

-- Books, files, recordings and tools share a catalogue. Each placement points to one external object.
-- Use another placement with the same storage key to reuse a file. A public book can have a WhatsApp order link.
CREATE TABLE resources (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id bigint REFERENCES courses(id),
  lesson_id bigint,
  class_id bigint,
  kind text NOT NULL CHECK (kind IN ('book','file','recording','link','template','tool','video')),
  title text NOT NULL,
  description text,
  storage_ref text NOT NULL,
  download_allowed boolean NOT NULL DEFAULT false,
  is_public boolean NOT NULL DEFAULT false,
  book_price numeric(14,2) CHECK (book_price >= 0),
  order_link text,
  FOREIGN KEY (course_id, lesson_id) REFERENCES lessons(course_id, id),
  FOREIGN KEY (course_id, class_id) REFERENCES classes(course_id, id),
  CHECK (num_nonnulls(lesson_id, class_id) <= 1),
  CHECK (course_id IS NOT NULL OR (lesson_id IS NULL AND class_id IS NULL))
);

-- @Assessments
-- Assignments and quizzes share scheduling, publication rules and optional lesson placement.
-- Assigned trainers publish a task. Copy it for material changes once a student has started. Set whole_course or add recipients.
CREATE TABLE assessments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id bigint NOT NULL REFERENCES courses(id),
  lesson_id bigint,
  author_id bigint NOT NULL REFERENCES staff(user_id),
  kind text NOT NULL CHECK (kind IN ('assignment','quiz')),
  title text NOT NULL,
  instructions text,
  whole_course boolean NOT NULL DEFAULT true,
  opens_at timestamptz,
  due_at timestamptz,
  reveal_at timestamptz,
  max_attempts integer NOT NULL DEFAULT 1 CHECK (max_attempts > 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','live','closed','archived','rejected')),
  UNIQUE (course_id, id),
  FOREIGN KEY (course_id, lesson_id) REFERENCES lessons(course_id, id),
  CHECK (opens_at < due_at)
);

-- A task can have several individual students or batches as recipients.
-- Trainers select targets before release. Resolve duplicate matches once, then check eligibility and paid access on every attempt.
CREATE TABLE assessment_targets (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assessment_id bigint NOT NULL,
  course_id bigint NOT NULL,
  batch_id bigint,
  student_id bigint,
  FOREIGN KEY (course_id, assessment_id) REFERENCES assessments(course_id, id),
  FOREIGN KEY (course_id, batch_id) REFERENCES batches(course_id, id),
  FOREIGN KEY (student_id, course_id) REFERENCES enrolments(student_id, course_id),
  CHECK (num_nonnulls(batch_id, student_id) = 1),
  UNIQUE (assessment_id, batch_id),
  UNIQUE (assessment_id, student_id)
);

-- A question holds its own fixed historical chart, possible choices and private grading key.
-- Store only the visible historical window in chart_snapshot. Keep the key and later data server-side. Lock questions after use.
CREATE TABLE questions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assessment_id bigint NOT NULL REFERENCES assessments(id),
  position integer NOT NULL CHECK (position > 0),
  kind text NOT NULL CHECK (kind IN ('buy_sell','choice','text')),
  prompt text NOT NULL,
  choices jsonb,
  chart_snapshot jsonb, -- Exchange, symbol, timeframe, cutoff, source version and visible OHLC bars
  grading_key jsonb, -- Private rubric and any hidden outcomes
  points numeric(9,2) NOT NULL CHECK (points > 0),
  UNIQUE (assessment_id, position),
  UNIQUE (assessment_id, id),
  CHECK (kind <> 'buy_sell' OR (chart_snapshot IS NOT NULL AND jsonb_typeof(chart_snapshot) = 'object'))
);

-- A student may try again. Each attempt keeps its own submission, overall grade, feedback and release time.
-- A student edits only an open attempt. The server checks the retry limit. Record regrading in audit_events.
CREATE TABLE attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assessment_id bigint NOT NULL,
  course_id bigint NOT NULL,
  student_id bigint NOT NULL,
  attempt_no integer NOT NULL CHECK (attempt_no > 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  score numeric(9,2) CHECK (score >= 0),
  feedback text,
  grader_id bigint REFERENCES staff(user_id), -- Empty for automatic grading
  graded_at timestamptz,
  released_at timestamptz,
  FOREIGN KEY (course_id, assessment_id) REFERENCES assessments(course_id, id),
  FOREIGN KEY (student_id, course_id) REFERENCES enrolments(student_id, course_id),
  UNIQUE (assessment_id, student_id, attempt_no),
  UNIQUE (assessment_id, id),
  CHECK (submitted_at >= started_at),
  CHECK (graded_at IS NULL OR (submitted_at IS NOT NULL AND graded_at >= submitted_at)),
  CHECK (released_at IS NULL OR (graded_at IS NOT NULL AND released_at >= graded_at))
);

-- Each answer joins one question to one attempt from the same assessment.
-- A Buy or Sell answer is a decision for grading. It never opens a trade or changes practice funds.
CREATE TABLE answers (
  attempt_id bigint NOT NULL,
  assessment_id bigint NOT NULL,
  question_id bigint NOT NULL,
  response text NOT NULL,
  details jsonb, -- Optional simulated entry, stop and target
  points_awarded numeric(9,2) CHECK (points_awarded >= 0),
  feedback text,
  PRIMARY KEY (attempt_id, question_id),
  FOREIGN KEY (assessment_id, attempt_id) REFERENCES attempts(assessment_id, id),
  FOREIGN KEY (assessment_id, question_id) REFERENCES questions(assessment_id, id)
);

-- @Billing
-- One payment attempt or refund per row. The agreed amount and payment reference preserve the receipt.
-- Verify payment at the provider or through an authorised offline check. Append a refund only after resolution. Count settled money once.
CREATE TABLE payments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id bigint NOT NULL REFERENCES students(user_id),
  kind text NOT NULL DEFAULT 'charge' CHECK (kind IN ('charge','refund')),
  original_id bigint, -- Settled charge for this student's refund
  term_months smallint CHECK (term_months IN (1,12)),
  amount_inr numeric(14,2) NOT NULL CHECK (amount_inr > 0),
  method text NOT NULL,
  reference text NOT NULL UNIQUE, -- Stable payment or refund ID with provider prefix
  receipt_no text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','settled','failed','cancelled')),
  due_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  verified_by bigint REFERENCES staff(user_id),
  UNIQUE (student_id, id),
  FOREIGN KEY (student_id, original_id) REFERENCES payments(student_id, id),
  CHECK ((status = 'settled') = (settled_at IS NOT NULL)),
  CHECK ((kind = 'charge' AND term_months IS NOT NULL AND original_id IS NULL)
      OR (kind = 'refund' AND term_months IS NULL AND original_id IS NOT NULL AND original_id <> id))
);

-- An access period can come from a subscription or a complimentary admin decision. One payment funds at most one period.
-- Monthly and annual terms grant all paid courses and the live simulator. A course grant never opens the simulator. Revoke by date and keep history.
CREATE TABLE access_periods (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id bigint NOT NULL REFERENCES students(user_id),
  payment_id bigint UNIQUE,
  course_id bigint REFERENCES courses(id), -- Empty means full Pro including live simulation
  granted_by bigint REFERENCES staff(user_id), -- Required for complimentary access
  reason text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz, -- Exclusive. Only a manual grant may be open-ended
  revoked_at timestamptz,
  revoked_by bigint REFERENCES staff(user_id),
  FOREIGN KEY (student_id, payment_id) REFERENCES payments(student_id, id),
  CHECK (ends_at > starts_at),
  CHECK ((revoked_at IS NULL) = (revoked_by IS NULL)),
  CHECK ((payment_id IS NOT NULL AND granted_by IS NULL AND course_id IS NULL AND ends_at IS NOT NULL)
      OR (payment_id IS NULL AND granted_by IS NOT NULL AND nullif(btrim(reason),'') IS NOT NULL))
);
CREATE INDEX access_student_start ON access_periods(student_id, starts_at DESC);

-- @Strategies
-- A trainer saves a reusable check in one of the 13 categories. Each published version has its own ID.
-- Validate the template and its allowed inputs in the API. Use raw OHLCV and derived candle values. Publish changes under a new ID.
CREATE TABLE rules (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES staff(user_id),
  previous_id bigint REFERENCES rules(id),
  category smallint NOT NULL CHECK (category BETWEEN 1 AND 13),
  title text NOT NULL CHECK (btrim(title) <> ''),
  description text,
  format_version integer NOT NULL DEFAULT 1 CHECK (format_version > 0),
  conditions jsonb NOT NULL, -- AND or OR with typed template and parameter objects
  visibility text NOT NULL DEFAULT 'draft' CHECK (visibility IN ('draft','published','retired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (previous_id <> id),
  CHECK ((jsonb_typeof(conditions)='object' AND conditions->>'type' IN ('AND','OR') AND jsonb_typeof(conditions->'children')='array' AND jsonb_array_length(conditions->'children')>0) IS TRUE)
);

-- Each version combines published rules. Only shared library strategies require admin approval.
-- Private strategies stay with their owner. A completed owner backtest on this validated revision enables practice without review. The API must scope private reads and writes to the signed-in owner.
CREATE TABLE strategies (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES users(id),
  previous_id bigint REFERENCES strategies(id),
  title text NOT NULL CHECK (btrim(title) <> ''),
  description text,
  pack_labels text[] NOT NULL DEFAULT '{}',
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','library')),
  direction text NOT NULL CHECK (direction IN ('buy','sell')),
  timeframe text NOT NULL CHECK (btrim(timeframe) <> ''),
  format_version integer NOT NULL DEFAULT 1 CHECK (format_version > 0),
  entry_logic jsonb NOT NULL, -- Nested AND, OR or SCORE groups containing immutable rule IDs
  exit_logic jsonb, -- Optional extra exit conditions
  risk_config jsonb NOT NULL, -- Quantity, stop_loss_pct and target_pct
  execution_config jsonb NOT NULL, -- Trigger, expiry and completed-candle behaviour
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','validated','submitted','approved','rejected','archived')),
  validated_at timestamptz,
  validation_report jsonb, -- Validator version and results for this exact revision
  review_test_id bigint, -- Completed backtest submitted for library review only
  reviewed_by bigint REFERENCES staff(user_id),
  reviewed_at timestamptz,
  review_note text,
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (previous_id <> id),
  CHECK (jsonb_typeof(entry_logic)='object' AND (exit_logic IS NULL OR jsonb_typeof(exit_logic)='object')),
  CHECK (jsonb_typeof(risk_config)='object' AND jsonb_typeof(execution_config)='object'),
  CHECK (visibility = 'library' OR (status IN ('draft','validated','archived') AND num_nonnulls(review_test_id,reviewed_by,reviewed_at,review_note)=0)),
  CHECK (status NOT IN ('submitted','approved','rejected') OR review_test_id IS NOT NULL),
  CHECK (status NOT IN ('approved','rejected') OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);

-- @Trading
-- Instruments map exchange symbols to the market feed. Tests and live sessions use the same symbol identity.
-- Preserve the symbol for historical trades. Recheck instrument availability before live practice.
CREATE TABLE instruments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exchange text NOT NULL,
  symbol text NOT NULL,
  feed_key text NOT NULL UNIQUE,
  name text,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (exchange, symbol)
);

-- @Strategies
-- A backtest applies one validated strategy version to historical prices and stores the assumptions and results.
-- Keep replay trades in the results with fees and slippage. The owner must complete a backtest on this exact version before private practice. A library submission needs a completed backtest for admin review.
CREATE TABLE strategy_tests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id),
  strategy_id bigint NOT NULL REFERENCES strategies(id),
  instrument_id bigint NOT NULL REFERENCES instruments(id),
  mode text NOT NULL DEFAULT 'backtest' CHECK (mode IN ('backtest','forward')),
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  data_version text NOT NULL,
  engine_version text NOT NULL,
  settings jsonb NOT NULL, -- Fees, slippage, price assumptions and tie-breaking rule
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','completed','failed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  results jsonb, -- Metrics and a simulated trade log or private report reference
  CHECK (period_end > period_start),
  CHECK (mode <> 'backtest' OR period_end <= started_at),
  CHECK (ended_at >= started_at),
  CHECK ((status='running') = (ended_at IS NULL)),
  CHECK (jsonb_typeof(settings)='object'),
  CHECK (status <> 'completed' OR (results IS NOT NULL AND jsonb_typeof(results)='object' AND results <> '{}'::jsonb))
);
ALTER TABLE strategies ADD CONSTRAINT reviewed_backtest FOREIGN KEY (review_test_id) REFERENCES strategy_tests(id);
CREATE INDEX strategy_run_history ON strategy_tests(strategy_id, started_at DESC);

-- A student starts their own validated and backtested private strategy or an approved library strategy for one instrument.
-- Check simulator access whenever an entry is attempted. Persist the last completed candle, pattern steps, zone bounds and expiry for recovery.
CREATE TABLE strategy_activations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id bigint NOT NULL REFERENCES students(user_id),
  strategy_id bigint NOT NULL REFERENCES strategies(id),
  instrument_id bigint NOT NULL REFERENCES instruments(id),
  state text NOT NULL DEFAULT 'active' CHECK (state IN ('active','paused','stopped')),
  started_at timestamptz NOT NULL DEFAULT now(),
  stopped_at timestamptz,
  last_processed_close timestamptz,
  runtime_state jsonb NOT NULL DEFAULT '{}',
  CHECK (jsonb_typeof(runtime_state)='object'),
  CHECK ((state='stopped') = (stopped_at IS NOT NULL)),
  CHECK (stopped_at >= started_at)
);
CREATE UNIQUE INDEX one_open_session ON strategy_activations(student_id,strategy_id,instrument_id) WHERE state <> 'stopped';

-- Signals record the decision and the values that caused it, including checks that never result in a trade.
-- Link each signal to one backtest or one virtual session. Use a stable setup ID for retries. Only an eligible session signal can open a practice trade.
CREATE TABLE strategy_signals (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  activation_id bigint REFERENCES strategy_activations(id),
  test_id bigint REFERENCES strategy_tests(id),
  setup_id text NOT NULL CHECK (btrim(setup_id) <> ''),
  signal_time timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  side text NOT NULL CHECK (side IN ('buy','sell')),
  status text NOT NULL CHECK (status IN ('pending','failed','expired','skipped','filled','simulated')),
  condition_results jsonb NOT NULL, -- Per-rule time, observed value, expected value and outcome
  reason text NOT NULL,
  CHECK (num_nonnulls(activation_id,test_id)=1),
  CHECK (expires_at > signal_time),
  CHECK (jsonb_typeof(condition_results)='object' AND condition_results <> '{}'::jsonb),
  CHECK ((test_id IS NULL AND status <> 'simulated') OR (test_id IS NOT NULL AND status NOT IN ('pending','filled'))),
  UNIQUE (activation_id, setup_id),
  UNIQUE (test_id, setup_id)
);

-- @Trading
-- A virtual trade records one entry and an optional full exit. Realised P&L comes only from closed trades.
-- Validate live access, funds, fresh quotes and the selected strategy. Preserve open positions across resets. Use a single full fill per side initially.
CREATE TABLE trades (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id bigint NOT NULL REFERENCES students(user_id),
  instrument_id bigint NOT NULL REFERENCES instruments(id),
  strategy_id bigint REFERENCES strategies(id),
  signal_id bigint UNIQUE REFERENCES strategy_signals(id), -- Empty for manual trades
  request_id text NOT NULL UNIQUE,
  side text NOT NULL CHECK (side IN ('buy','sell')),
  quantity bigint NOT NULL CHECK (quantity > 0),
  entry_price numeric(18,6) NOT NULL CHECK (entry_price > 0),
  opened_at timestamptz NOT NULL,
  stop_price numeric(18,6) CHECK (stop_price > 0),
  target_price numeric(18,6) CHECK (target_price > 0),
  exit_price numeric(18,6) CHECK (exit_price > 0),
  closed_at timestamptz,
  realised_pnl numeric(30,2) GENERATED ALWAYS AS
    (round((exit_price - entry_price) * quantity * CASE WHEN side = 'buy' THEN 1 ELSE -1 END, 2)) STORED,
  CHECK ((strategy_id IS NULL) = (signal_id IS NULL)),
  CHECK ((exit_price IS NULL) = (closed_at IS NULL)),
  CHECK (closed_at >= opened_at)
);
CREATE INDEX trade_history ON trades(student_id, opened_at DESC);

-- Each admin reset posts a capital adjustment. The opening amount and trading P&L stay independent.
-- Lock the same student for trades and resets. A reset changes the settled practice balance to ₹1,00,000 and leaves unrealised P&L untouched.
CREATE TABLE capital_resets (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id bigint NOT NULL REFERENCES students(user_id),
  admin_id bigint NOT NULL REFERENCES staff(user_id),
  request_id text NOT NULL UNIQUE,
  reason text NOT NULL CHECK (btrim(reason) <> ''),
  balance_before numeric(30,2) NOT NULL,
  adjustment numeric(30,2) GENERATED ALWAYS AS (100000.00 - balance_before) STORED,
  reset_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- @Communication
-- A conversation can be a direct message, lesson discussion, suggestion, ticket or billing request.
-- For a refund or cancellation, open a request and notify admins. A message does not move money or end coverage. Staff record the agreed decision.
CREATE TABLE conversations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  creator_id bigint NOT NULL REFERENCES users(id),
  recipient_id bigint REFERENCES users(id), -- Direct recipient or assigned support agent
  kind text NOT NULL CHECK (kind IN ('direct','discussion','support','refund','cancellation','suggestion','instructions','order')),
  subject text NOT NULL,
  lesson_id bigint REFERENCES lessons(id),
  payment_id bigint REFERENCES payments(id),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','closed')),
  priority text NOT NULL DEFAULT 'normal',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'direct' OR recipient_id IS NOT NULL),
  CHECK (kind <> 'discussion' OR lesson_id IS NOT NULL)
);

-- Every reply keeps its own author, message and time.
-- Allow participants, authorised support staff or eligible lesson members to post. Preserve billing replies and restrict private threads.
CREATE TABLE messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation_id bigint NOT NULL REFERENCES conversations(id),
  author_id bigint NOT NULL REFERENCES users(id),
  body text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now()
);

-- Reminders, approval notices and billing alerts have an individual delivery and read state.
-- The service queues email or in-app notices. Only recipients mark their own notices read. Retry email failures with the same delivery key.
CREATE TABLE notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient_id bigint NOT NULL REFERENCES users(id),
  conversation_id bigint REFERENCES conversations(id),
  channel text NOT NULL CHECK (channel IN ('email','in_app')),
  delivery_key text NOT NULL UNIQUE,
  body text NOT NULL,
  send_after timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  read_at timestamptz
);

-- Public news and course announcements have a shared publication window.
-- Staff publish to the homepage or one course. Restrict course announcements to the correct audience.
CREATE TABLE announcements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_id bigint NOT NULL REFERENCES staff(user_id),
  course_id bigint REFERENCES courses(id),
  title text NOT NULL,
  body text NOT NULL,
  published_at timestamptz,
  expires_at timestamptz,
  CHECK (expires_at > published_at)
);

-- @Operations
-- A certificate has a verification number, issue history and the template used when it was awarded.
-- Verify completion before issue. Revoke or reissue while preserving the earlier award. Public lookup exposes only approved fields.
CREATE TABLE certificates (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  enrolment_id bigint NOT NULL REFERENCES enrolments(id),
  verification_code text NOT NULL UNIQUE,
  issued_by bigint NOT NULL REFERENCES staff(user_id),
  issued_at timestamptz NOT NULL DEFAULT now(),
  template_snapshot jsonb NOT NULL,
  file_key text,
  revoked_at timestamptz,
  CHECK (revoked_at >= issued_at)
);

-- One event records who approved, rejected or changed a sensitive record and when.
-- The API appends decisions and changes in the same transaction. Use a stable entity reference and omit secrets and answer keys.
CREATE TABLE audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id bigint REFERENCES users(id), -- Empty for an automatic service action
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_key text NOT NULL, -- Logical target, including composite keys
  details jsonb NOT NULL DEFAULT '{}',
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- Editable settings include two prices, accepted payment methods, permission defaults and certificate templates.
-- Store each named configuration separately. Validate against an application schema, log edits and keep integration secrets in a secret store.
CREATE TABLE settings (
  name text PRIMARY KEY,
  value jsonb NOT NULL,
  changed_by bigint NOT NULL REFERENCES staff(user_id),
  changed_at timestamptz NOT NULL DEFAULT now()
);

-- A backup run tracks selected data, requester, time and outcome independently of the actual backup.
-- Admins request or schedule backups. An external worker writes encrypted backup files and records results here.
CREATE TABLE backup_runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  requested_by bigint REFERENCES staff(user_id),
  scope jsonb NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL CHECK (status IN ('queued','running','succeeded','failed')),
  storage_ref text,
  CHECK (finished_at >= requested_at)
);

-- Calculated results. No extra balance, student-count, income or dashboard tables.
CREATE VIEW practice_balances AS
SELECT s.user_id AS student_id, 100000.00::numeric AS opening_inr,
       coalesce(t.pnl,0) AS lifetime_realised_pnl,
       coalesce(r.adjustments,0) AS reset_total,
       100000.00 + coalesce(t.pnl,0) + coalesce(r.adjustments,0) AS settled_balance
FROM students s
LEFT JOIN (SELECT student_id, sum(realised_pnl) AS pnl FROM trades GROUP BY student_id) t ON t.student_id = s.user_id
LEFT JOIN (SELECT student_id, sum(adjustment) AS adjustments FROM capital_resets GROUP BY student_id) r ON r.student_id = s.user_id;

CREATE VIEW income_by_day AS
SELECT (settled_at AT TIME ZONE 'Asia/Kolkata')::date AS receipt_day,
       sum(CASE WHEN kind = 'charge' THEN amount_inr ELSE 0 END) AS collected,
       sum(CASE WHEN kind = 'refund' THEN amount_inr ELSE 0 END) AS refunded,
       sum(CASE WHEN kind = 'charge' THEN amount_inr ELSE -amount_inr END) AS net_receipts
FROM payments WHERE status = 'settled' GROUP BY 1;

-- All callers must be trusted backend code. A user-supplied actor ID is never sufficient authentication.
CREATE FUNCTION active_admin(p_id bigint) RETURNS boolean
LANGUAGE sql STABLE SET search_path = academy, pg_catalog AS $$
  SELECT EXISTS (SELECT 1 FROM staff s JOIN users u ON s.user_id=u.id
                 WHERE u.id=p_id AND u.is_active AND s.is_admin)
$$;

CREATE FUNCTION check_academy_roles() RETURNS trigger
LANGUAGE plpgsql SET search_path = academy, pg_catalog AS $$
BEGIN
  IF TG_TABLE_NAME='courses' THEN
    IF NEW.status='approved' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status OR OLD.approved_by IS DISTINCT FROM NEW.approved_by OR OLD.approved_at IS DISTINCT FROM NEW.approved_at)
       AND NOT active_admin(NEW.approved_by) THEN RAISE EXCEPTION 'Active admin approval required'; END IF;
    IF NEW.status='approved' AND NEW.published_at IS NOT NULL AND NOT EXISTS
      (SELECT 1 FROM course_trainers ct JOIN staff s ON s.user_id=ct.trainer_id JOIN users u ON u.id=s.user_id
       WHERE ct.course_id=NEW.id AND ct.is_active AND s.is_trainer AND u.is_active)
       THEN RAISE EXCEPTION 'Assign a trainer before publication'; END IF;
  ELSIF TG_TABLE_NAME='course_trainers' THEN
    IF NEW.is_active AND NOT EXISTS (SELECT FROM staff s JOIN users u ON u.id=s.user_id
       WHERE s.user_id=NEW.trainer_id AND s.is_trainer AND u.is_active)
       THEN RAISE EXCEPTION 'Active trainer required'; END IF;
  ELSIF TG_TABLE_NAME='classes' THEN
    IF NEW.status IN ('scheduled','live') AND NOT EXISTS
      (SELECT FROM course_trainers ct JOIN staff s ON s.user_id=ct.trainer_id JOIN users u ON u.id=s.user_id
       WHERE ct.course_id=NEW.course_id AND ct.trainer_id=NEW.trainer_id AND ct.is_active AND s.is_trainer AND u.is_active)
       THEN RAISE EXCEPTION 'Host must teach this course'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER course_review BEFORE INSERT OR UPDATE ON courses FOR EACH ROW EXECUTE FUNCTION check_academy_roles();
CREATE TRIGGER trainer_link BEFORE INSERT OR UPDATE ON course_trainers FOR EACH ROW EXECUTE FUNCTION check_academy_roles();
CREATE TRIGGER class_host BEFORE INSERT OR UPDATE ON classes FOR EACH ROW EXECUTE FUNCTION check_academy_roles();

-- A NULL course requests the live simulator. A course grant cannot unlock the simulator.
CREATE FUNCTION has_coverage(p_student bigint, p_course bigint DEFAULT NULL, p_at timestamptz DEFAULT statement_timestamp())
RETURNS boolean LANGUAGE sql STABLE SET search_path = academy, pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1 FROM access_periods a JOIN users u ON u.id=a.student_id
    WHERE a.student_id=p_student AND u.is_active AND (a.course_id IS NULL OR a.course_id=p_course)
      AND a.starts_at<=p_at AND (a.ends_at IS NULL OR p_at<a.ends_at)
      AND (a.revoked_at IS NULL OR p_at<a.revoked_at))
$$;

CREATE FUNCTION can_study(p_student bigint, p_course bigint, p_at timestamptz DEFAULT statement_timestamp())
RETURNS boolean LANGUAGE sql STABLE SET search_path = academy, pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1 FROM enrolments e JOIN courses c ON c.id=e.course_id JOIN users u ON u.id=e.student_id
    WHERE e.student_id=p_student AND e.course_id=p_course AND u.is_active AND e.status='active'
      AND c.status='approved' AND c.published_at<=p_at AND (NOT c.is_paid OR has_coverage(p_student,p_course,p_at)))
$$;

-- Serialize allocation per course. Withdrawal must take the same course lock and clear both seat columns.
CREATE FUNCTION enrol_student(p_student bigint,p_course bigint) RETURNS bigint
LANGUAGE plpgsql SET search_path = academy, pg_catalog AS $$
DECLARE c courses%ROWTYPE; e enrolments%ROWTYPE; b bigint; n smallint; eid bigint;
BEGIN
  SELECT * INTO STRICT c FROM courses WHERE id=p_course FOR UPDATE;
  IF c.status<>'approved' OR c.published_at IS NULL OR c.published_at>statement_timestamp()
    OR NOT EXISTS (SELECT 1 FROM users WHERE id=p_student AND is_active)
    OR (c.is_paid AND NOT has_coverage(p_student,p_course)) THEN RAISE EXCEPTION 'Course unavailable'; END IF;
  SELECT * INTO e FROM enrolments WHERE student_id=p_student AND course_id=p_course FOR UPDATE;
  IF e.status='blocked' THEN RAISE EXCEPTION 'Enrolment blocked'; END IF;
  IF e.status='active' THEN RETURN e.id; END IF;
  SELECT ba.id, x.seat INTO b,n FROM batches ba CROSS JOIN generate_series(1,20) AS x(seat)
  WHERE ba.course_id=p_course AND NOT EXISTS
    (SELECT 1 FROM enrolments en WHERE en.batch_id=ba.id AND en.seat_no=x.seat)
  ORDER BY ba.batch_no,x.seat LIMIT 1;
  IF b IS NULL THEN
    INSERT INTO batches(course_id,batch_no)
      SELECT p_course,coalesce(max(batch_no),0)+1 FROM batches WHERE course_id=p_course RETURNING id INTO b;
    n:=1;
  END IF;
  INSERT INTO enrolments(student_id,course_id,batch_id,seat_no)
    VALUES (p_student,p_course,b,n)
    ON CONFLICT (student_id,course_id) DO UPDATE SET batch_id=excluded.batch_id,seat_no=excluded.seat_no,status='active'
    RETURNING id INTO eid;
  RETURN eid;
END $$;

-- Serialize payment changes, trade settlement and resets by student. Use READ COMMITTED.
CREATE FUNCTION payment_check() RETURNS trigger LANGUAGE plpgsql SET search_path = academy, pg_catalog AS $$
DECLARE charge numeric; refunded numeric;
BEGIN
  IF TG_OP='UPDATE' AND (OLD.status='settled' OR OLD.student_id<>NEW.student_id OR OLD.reference<>NEW.reference
     OR OLD.kind<>NEW.kind OR OLD.term_months IS DISTINCT FROM NEW.term_months OR OLD.amount_inr<>NEW.amount_inr)
     THEN RAISE EXCEPTION 'Keep payment terms and settled records unchanged'; END IF;
  PERFORM 1 FROM students WHERE user_id=NEW.student_id FOR UPDATE;
  IF NEW.kind='refund' THEN
    SELECT amount_inr INTO STRICT charge FROM payments WHERE id=NEW.original_id AND student_id=NEW.student_id
      AND status='settled' AND kind='charge' FOR UPDATE;
    SELECT coalesce(sum(amount_inr),0) INTO refunded FROM payments WHERE original_id=NEW.original_id AND status='settled';
    IF NEW.amount_inr+refunded>charge THEN RAISE EXCEPTION 'Refund exceeds charge'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_payment BEFORE INSERT OR UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION payment_check();

-- One clock boundary for adjacent terms. Only paid periods affect the next paid start.
CREATE FUNCTION period_check() RETURNS trigger LANGUAGE plpgsql SET search_path = academy, pg_catalog AS $$
DECLARE p payments%ROWTYPE; last_end timestamptz;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL OR NOT active_admin(NEW.revoked_by)
       OR (to_jsonb(OLD)-'revoked_at'-'revoked_by')<>(to_jsonb(NEW)-'revoked_at'-'revoked_by')
       THEN RAISE EXCEPTION 'Only admin revocation is allowed'; END IF;
    PERFORM 1 FROM students WHERE user_id=NEW.student_id FOR UPDATE;
    RETURN NEW;
  END IF;
  IF NEW.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'Use a separate revocation'; END IF;
  IF NEW.payment_id IS NULL THEN
    IF NOT active_admin(NEW.granted_by) THEN RAISE EXCEPTION 'Admin grant required'; END IF;
  ELSE
    PERFORM 1 FROM students WHERE user_id=NEW.student_id FOR UPDATE;
    SELECT * INTO STRICT p FROM payments WHERE id=NEW.payment_id AND student_id=NEW.student_id
      AND status='settled' AND kind='charge';
    SELECT max(least(ends_at,revoked_at)) INTO last_end FROM access_periods
      WHERE student_id=p.student_id AND payment_id IS NOT NULL AND (revoked_at IS NULL OR revoked_at>starts_at);
    NEW.starts_at:=greatest(p.settled_at,last_end);
    NEW.ends_at:=((NEW.starts_at AT TIME ZONE 'Asia/Kolkata')+make_interval(months=>p.term_months)) AT TIME ZONE 'Asia/Kolkata';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_period BEFORE INSERT OR UPDATE ON access_periods FOR EACH ROW EXECUTE FUNCTION period_check();

CREATE FUNCTION issue_period() RETURNS trigger LANGUAGE plpgsql SET search_path = academy, pg_catalog AS $$
BEGIN
  IF NEW.status='settled' AND NEW.kind='charge' THEN
    INSERT INTO access_periods(student_id,payment_id) VALUES(NEW.student_id,NEW.id);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER issue_access AFTER INSERT OR UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION issue_period();

CREATE FUNCTION capital_check() RETURNS trigger LANGUAGE plpgsql SET search_path = academy, pg_catalog AS $$
BEGIN
  PERFORM 1 FROM students WHERE user_id=NEW.student_id FOR UPDATE;
  IF TG_TABLE_NAME='capital_resets' THEN
    IF NOT active_admin(NEW.admin_id) THEN RAISE EXCEPTION 'Only admins can reset capital'; END IF;
    SELECT settled_balance INTO STRICT NEW.balance_before FROM practice_balances WHERE student_id=NEW.student_id;
    NEW.reset_at:=clock_timestamp();
  ELSIF TG_OP='INSERT' THEN
    IF NOT has_coverage(NEW.student_id) THEN RAISE EXCEPTION 'Live simulator access required'; END IF;
    IF NEW.closed_at IS NOT NULL THEN RAISE EXCEPTION 'New trade must be open'; END IF;
  ELSE
    IF OLD.closed_at IS NOT NULL OR (to_jsonb(OLD)-'exit_price'-'closed_at'-'stop_price'-'target_price'-'realised_pnl')
      <>(to_jsonb(NEW)-'exit_price'-'closed_at'-'stop_price'-'target_price'-'realised_pnl')
      THEN RAISE EXCEPTION 'Preserve trade identity, entry and closed trades'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_trade BEFORE INSERT OR UPDATE ON trades FOR EACH ROW EXECUTE FUNCTION capital_check();
CREATE TRIGGER check_reset BEFORE INSERT ON capital_resets FOR EACH ROW EXECUTE FUNCTION capital_check();

CREATE FUNCTION preserve_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Preserve history in %', TG_TABLE_NAME;
END $$;
CREATE TRIGGER keep_payments BEFORE DELETE ON payments FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER keep_periods BEFORE DELETE ON access_periods FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER keep_trades BEFORE DELETE ON trades FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER keep_resets BEFORE UPDATE OR DELETE ON capital_resets FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER keep_audit BEFORE UPDATE OR DELETE ON audit_events FOR EACH ROW EXECUTE FUNCTION preserve_history();

-- The API validates the template catalogue, available history, units, allowed parameter ranges,
-- market calendar and ownership before it records a successful report. Only the trusted service
-- may set validation results or supply an actor ID. These guards check shared invariants.
CREATE FUNCTION rule_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=academy,pg_catalog AS $$
DECLARE c jsonb;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF OLD.visibility='retired' OR (OLD.visibility='published' AND
      (NEW.visibility<>'retired' OR (to_jsonb(NEW)-'visibility')<>(to_jsonb(OLD)-'visibility')))
      THEN RAISE EXCEPTION 'Create a new rule version'; END IF;
    IF NEW.owner_id<>OLD.owner_id THEN RAISE EXCEPTION 'Rule owner cannot change'; END IF;
  END IF;
  IF NEW.visibility <> 'retired' AND NOT EXISTS (SELECT 1 FROM staff s JOIN users u ON u.id=s.user_id
    WHERE s.user_id=NEW.owner_id AND s.is_trainer AND u.is_active)
    THEN RAISE EXCEPTION 'An active trainer must own the rule'; END IF;
  FOR c IN SELECT value FROM jsonb_array_elements(NEW.conditions->'children') LOOP
    IF coalesce(btrim(c->>'template'),'')='' OR jsonb_typeof(c->'parameters') IS DISTINCT FROM 'object'
      THEN RAISE EXCEPTION 'A rule needs a template and parameters'; END IF;
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_rule BEFORE INSERT OR UPDATE ON rules FOR EACH ROW EXECUTE FUNCTION rule_guard();

CREATE FUNCTION check_logic(node jsonb, depth integer DEFAULT 0) RETURNS bigint[]
LANGUAGE plpgsql SET search_path=academy,pg_catalog AS $$
DECLARE child jsonb; rid bigint; ids bigint[]:='{}'; total numeric:=0; wt numeric;
BEGIN
  IF depth>12 OR jsonb_typeof(node) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid strategy group'; END IF;
  IF node ? 'rule_id' THEN
    IF depth=0 OR node ? 'children' OR node ? 'type' OR jsonb_typeof(node->'rule_id')<>'number'
       OR (node->>'rule_id') !~ '^[1-9][0-9]*$' THEN RAISE EXCEPTION 'Invalid rule reference'; END IF;
    rid:=(node->>'rule_id')::bigint;
    PERFORM 1 FROM rules WHERE id=rid AND visibility='published' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'A referenced rule is unavailable'; END IF;
    RETURN ARRAY[rid];
  END IF;
  IF coalesce(node->>'type','') NOT IN ('AND','OR','SCORE') OR jsonb_typeof(node->'children') IS DISTINCT FROM 'array'
     OR jsonb_array_length(node->'children')=0 THEN RAISE EXCEPTION 'Use a nonempty AND, OR or SCORE group'; END IF;
  FOR child IN SELECT value FROM jsonb_array_elements(node->'children') LOOP
    ids:=ids || check_logic(child,depth+1);
    IF node->>'type'='SCORE' THEN
      IF jsonb_typeof(child->'weight') IS DISTINCT FROM 'number' OR
        (child ? 'mandatory' AND jsonb_typeof(child->'mandatory')<>'boolean') THEN RAISE EXCEPTION 'Check score weights'; END IF;
      wt:=(child->>'weight')::numeric;
      IF wt<=0 THEN RAISE EXCEPTION 'Nonpositive weight'; END IF;
      total:=total+wt;
    END IF;
  END LOOP;
  IF node->>'type'='SCORE' THEN
    IF jsonb_typeof(node->'minimum') IS DISTINCT FROM 'number' OR (node->>'minimum')::numeric NOT BETWEEN 0 AND total
       OR (node->>'minimum')::numeric=0 OR cardinality(ids)<>(SELECT count(DISTINCT n) FROM unnest(ids) AS v(n))
       THEN RAISE EXCEPTION 'Invalid score or duplicate rule'; END IF;
  END IF;
  RETURN ids;
END $$;

CREATE FUNCTION strategy_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=academy,pg_catalog AS $$
DECLARE r jsonb:=NEW.risk_config;
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.status<>'draft' THEN RAISE EXCEPTION 'Start with a draft'; END IF;
 ELSE
   IF OLD.owner_id<>NEW.owner_id OR OLD.id<>NEW.id THEN RAISE EXCEPTION 'Keep strategy identity'; END IF;
   IF OLD.status<>'draft' AND
     (to_jsonb(OLD)-ARRAY['status','review_test_id','review_note','reviewed_by','reviewed_at','is_enabled'])<>
     (to_jsonb(NEW)-ARRAY['status','review_test_id','review_note','reviewed_by','reviewed_at','is_enabled'])
     THEN RAISE EXCEPTION 'Create a new strategy version'; END IF;
   IF NEW.status<>OLD.status AND NOT ((OLD.status='draft' AND NEW.status='validated')
     OR (OLD.status='validated' AND NEW.visibility='library' AND NEW.status='submitted')
     OR (OLD.status='submitted' AND NEW.status IN ('approved','rejected')) OR NEW.status='archived')
     THEN RAISE EXCEPTION 'Invalid strategy workflow transition'; END IF;
   IF OLD.status IN ('submitted','approved','rejected','archived') AND NEW.review_test_id IS DISTINCT FROM OLD.review_test_id
     THEN RAISE EXCEPTION 'Cannot swap the submitted test'; END IF;
   IF OLD.status IN ('approved','rejected','archived') AND
      (NEW.reviewed_by,NEW.reviewed_at,NEW.review_note) IS DISTINCT FROM (OLD.reviewed_by,OLD.reviewed_at,OLD.review_note)
      THEN RAISE EXCEPTION 'Keep the review decision'; END IF;
 END IF;
 IF NEW.visibility='library' AND NEW.status<>'archived' AND NOT EXISTS
   (SELECT FROM staff s JOIN users u ON u.id=s.user_id WHERE s.user_id=NEW.owner_id AND s.is_trainer AND u.is_active)
   THEN RAISE EXCEPTION 'Only trainers can submit shared strategies'; END IF;
 IF NEW.status IN ('draft','validated','submitted') AND num_nonnulls(NEW.reviewed_by,NEW.reviewed_at,NEW.review_note)>0
   THEN RAISE EXCEPTION 'Wait for admin review'; END IF;
 IF NEW.status IN ('draft','validated') AND NEW.review_test_id IS NOT NULL THEN RAISE EXCEPTION 'Submit a test after it runs'; END IF;
 IF NEW.status='draft' THEN
   NEW.validated_at:=NULL; NEW.validation_report:=NULL;
 ELSIF NEW.status='validated' AND OLD.status='draft' THEN
   IF (NEW.validation_report->'passed') IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Validation report required'; END IF;
   PERFORM check_logic(NEW.entry_logic);
   IF NEW.exit_logic IS NOT NULL THEN PERFORM check_logic(NEW.exit_logic); END IF;
   IF NOT coalesce(jsonb_typeof(r->'quantity')='number' AND (r->>'quantity') ~ '^[1-9][0-9]*$'
     AND jsonb_typeof(r->'stop_loss_pct')='number' AND (r->>'stop_loss_pct')::numeric>0 AND (r->>'stop_loss_pct')::numeric<100
     AND jsonb_typeof(r->'target_pct')='number' AND (r->>'target_pct')::numeric>0 AND (r->>'target_pct')::numeric<100
     AND NEW.execution_config->>'trigger' IN ('next_candle_open','manual_confirmation')
     AND NEW.execution_config->'completed_candle_only'='true'::jsonb
     AND (NEW.execution_config->>'expires_after_bars') ~ '^[1-9][0-9]*$',false)
     THEN RAISE EXCEPTION 'Invalid risk or execution settings'; END IF;
   NEW.validated_at:=clock_timestamp();
 ELSIF NEW.status='submitted' AND NOT EXISTS
   (SELECT FROM strategy_tests WHERE id=NEW.review_test_id AND strategy_id=NEW.id AND mode='backtest' AND status='completed')
   THEN RAISE EXCEPTION 'Submit a completed historical test of this version';
 ELSIF NEW.status IN ('approved','rejected') AND OLD.status='submitted' THEN
   IF NOT active_admin(NEW.reviewed_by) THEN RAISE EXCEPTION 'Admin review required'; END IF;
   IF NEW.status='approved' THEN
     PERFORM check_logic(NEW.entry_logic);
     IF NEW.exit_logic IS NOT NULL THEN PERFORM check_logic(NEW.exit_logic); END IF;
   END IF;
   NEW.reviewed_at:=clock_timestamp();
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_strategy BEFORE INSERT OR UPDATE ON strategies FOR EACH ROW EXECUTE FUNCTION strategy_guard();

CREATE FUNCTION test_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=academy,pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
   IF OLD.status<>'running' OR (to_jsonb(OLD)-ARRAY['status','ended_at','results'])<>(to_jsonb(NEW)-ARRAY['status','ended_at','results'])
     THEN RAISE EXCEPTION 'Keep test inputs and completed results'; END IF;
 ELSE
   IF NOT EXISTS (SELECT 1 FROM strategies s JOIN users u ON u.id=NEW.user_id WHERE s.id=NEW.strategy_id AND u.is_active
      AND ((s.owner_id=NEW.user_id AND s.status IN ('validated','approved')) OR
        (s.visibility='library' AND s.status='approved' AND s.is_enabled AND has_coverage(NEW.user_id))))
     THEN RAISE EXCEPTION 'A validated strategy and authorised runner are required'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_test BEFORE INSERT OR UPDATE ON strategy_tests FOR EACH ROW EXECUTE FUNCTION test_guard();
CREATE FUNCTION eligible_strategy(learner bigint, sid bigint, market bigint) RETURNS boolean
LANGUAGE plpgsql SET search_path=academy,pg_catalog AS $$
DECLARE s strategies%ROWTYPE;
BEGIN
 -- A private strategy stays validated. A completed owner backtest makes that revision eligible.
 -- Only shared strategies enter the admin approval queue.
 SELECT st.* INTO s FROM strategies st
 WHERE st.id=sid AND st.is_enabled AND (
   (st.visibility='library' AND st.status='approved')
   OR (st.visibility='private' AND st.owner_id=learner AND st.status='validated'
       AND EXISTS (SELECT 1 FROM strategy_tests t WHERE t.strategy_id=st.id
                   AND t.user_id=learner AND t.mode='backtest' AND t.status='completed'))
 ) FOR SHARE OF st;
 IF NOT FOUND OR NOT has_coverage(learner) OR NOT EXISTS(SELECT FROM instruments WHERE id=market AND is_active) THEN RETURN false; END IF;
 PERFORM check_logic(s.entry_logic);
 IF s.exit_logic IS NOT NULL THEN PERFORM check_logic(s.exit_logic); END IF;
 RETURN true;
END $$;

CREATE FUNCTION session_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=academy,pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' AND (OLD.state='stopped' OR (OLD.student_id,OLD.strategy_id,OLD.instrument_id,OLD.started_at)
    IS DISTINCT FROM (NEW.student_id,NEW.strategy_id,NEW.instrument_id,NEW.started_at))
    THEN RAISE EXCEPTION 'Keep the original practice session'; END IF;
 IF NEW.state='active' AND NOT eligible_strategy(NEW.student_id,NEW.strategy_id,NEW.instrument_id)
   THEN RAISE EXCEPTION 'Eligible strategy and active simulator access required'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_session BEFORE INSERT OR UPDATE ON strategy_activations FOR EACH ROW EXECUTE FUNCTION session_guard();

CREATE FUNCTION signal_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=academy,pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
   IF OLD.status<>'pending' OR NEW.status NOT IN ('filled','expired','skipped','failed')
    OR (to_jsonb(OLD)-ARRAY['status','reason'])<>(to_jsonb(NEW)-ARRAY['status','reason'])
    OR (NEW.status='filled' AND NOT EXISTS (SELECT FROM trades WHERE signal_id=NEW.id))
    THEN RAISE EXCEPTION 'Preserve signal evidence'; END IF;
 ELSIF NEW.test_id IS NOT NULL THEN
   PERFORM 1 FROM strategy_tests t JOIN strategies s ON s.id=t.strategy_id WHERE t.id=NEW.test_id
      AND t.status='running' AND NEW.signal_time BETWEEN t.period_start AND t.period_end AND s.direction=NEW.side FOR SHARE OF t;
   IF NOT FOUND THEN RAISE EXCEPTION 'Signal must belong to a running test'; END IF;
 ELSE
   PERFORM 1 FROM strategy_activations a JOIN strategies s ON s.id=a.strategy_id WHERE a.id=NEW.activation_id
      AND a.state='active' AND s.direction=NEW.side AND NEW.signal_time>=a.started_at
      AND eligible_strategy(a.student_id,a.strategy_id,a.instrument_id) FOR SHARE OF a;
   IF NOT FOUND OR NEW.status='filled' THEN RAISE EXCEPTION 'Invalid practice signal'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_signal BEFORE INSERT OR UPDATE ON strategy_signals FOR EACH ROW EXECUTE FUNCTION signal_guard();

-- A manual trade has no signal or strategy. A strategy trade must originate from the matching live session.
CREATE FUNCTION fill_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=academy,pg_catalog AS $$
BEGIN
 IF NEW.signal_id IS NULL THEN RETURN NEW; END IF;
 PERFORM 1 FROM strategy_signals sig JOIN strategy_activations a ON a.id=sig.activation_id
 JOIN strategies s ON s.id=a.strategy_id WHERE sig.id=NEW.signal_id AND sig.status='pending' AND a.state='active'
   AND a.student_id=NEW.student_id AND a.strategy_id=NEW.strategy_id AND a.instrument_id=NEW.instrument_id
   AND sig.side=NEW.side AND NEW.opened_at>=sig.signal_time AND NEW.opened_at<sig.expires_at
   AND statement_timestamp()>=sig.signal_time AND clock_timestamp()<sig.expires_at
   AND NEW.quantity=(s.risk_config->>'quantity')::bigint
   AND eligible_strategy(a.student_id,a.strategy_id,a.instrument_id) FOR UPDATE OF sig FOR SHARE OF a;
 IF NOT FOUND THEN RAISE EXCEPTION 'A matching pending practice signal is required'; END IF;
 UPDATE strategy_signals SET status='filled' WHERE id=NEW.signal_id;
 RETURN NEW;
END $$;
CREATE TRIGGER link_fill AFTER INSERT ON trades FOR EACH ROW EXECUTE FUNCTION fill_guard();

-- Keep live fills separate from simulated backtest results. An open position is excluded from realised P&L.
CREATE VIEW strategy_performance AS
SELECT a.student_id, a.strategy_id, a.instrument_id,
       count(t.id) AS entries,
       count(t.closed_at) AS closed_trades,
       count(t.id) FILTER (WHERE t.realised_pnl>0) AS wins,
       count(t.id) FILTER (WHERE t.realised_pnl<0) AS losses,
       count(t.id) FILTER (WHERE t.realised_pnl=0) AS break_even,
       coalesce(sum(t.realised_pnl),0) AS realised_pnl
FROM strategy_activations a LEFT JOIN strategy_signals sg ON sg.activation_id=a.id
LEFT JOIN trades t ON t.signal_id=sg.id GROUP BY a.student_id,a.strategy_id,a.instrument_id;

CREATE TRIGGER keep_rules BEFORE DELETE ON rules FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER keep_strategies BEFORE DELETE ON strategies FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER keep_strategy_tests BEFORE DELETE ON strategy_tests FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER keep_strategy_activations BEFORE DELETE ON strategy_activations FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER keep_strategy_signals BEFORE DELETE ON strategy_signals FOR EACH ROW EXECUTE FUNCTION preserve_history();

-- Grant only the required operations to the trusted application role during deployment.
REVOKE ALL ON SCHEMA academy FROM PUBLIC;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA academy FROM PUBLIC;
COMMIT;
