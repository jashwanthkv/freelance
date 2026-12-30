export const INITIAL_DATA = {
  academy: {
    name: "AlphaTrade Academy",
    tagline: "Structured Price Action, Strategy & Market Simulation",
    timezone: "Asia/Kolkata (IST)",
    currency: "INR (₹)",
    language: "English",
    allowSignup: true,
    maintenanceMode: false,
    twoFactorEnabled: true,
    lastBackup: "2026-12-30 09:00 IST",
  },
  home: {
    categories: ["Price Action", "Options & Hedging", "Intraday Momentum", "Swing Trading"],
    books: ["Market Structure Handbook", "Candlestick Psychology", "Risk & Position Sizing"],
    announcements: [
      { id: "ANN-1", title: "January Live Cohort Opens", date: "2026-12-30", audience: "All Users", text: "New intraday price action batch starts Jan 5 at 7:00 PM IST." },
      { id: "ANN-2", title: "Pro Simulator Backtest Update", date: "2026-12-28", audience: "Students", text: "5-minute NSE historical replay now enabled for Pro plans." },
    ],
    reviews: [
      { student: "Aarav Mehta", rating: 5, comment: "Live chart replay helped me fix my entry timing." },
      { student: "Priya Nair", rating: 5, comment: "Clear modules and instant feedback on assignments." },
    ],
  },
  students: [
    { id: "STU-101", name: "Aarav Mehta", email: "aarav@example.com", phone: "+91 98201 11223", course: "Price Action Mastery", batch: "Batch A", teacher: "Vikram Rao", status: "Active", payment: "Paid", balance: 0, attendance: 92, progress: 84, avgScore: 88, joined: "2026-10-12" },
    { id: "STU-102", name: "Priya Nair", email: "priya@example.com", phone: "+91 98450 22334", course: "Options & Hedging", batch: "Batch B", teacher: "Neha Kapoor", status: "Active", payment: "Pending", balance: 4500, attendance: 85, progress: 67, avgScore: 79, joined: "2026-11-03" },
    { id: "STU-103", name: "Rohan Das", email: "rohan@example.com", phone: "+91 98300 33445", course: "Price Action Mastery", batch: "Batch A", teacher: "Vikram Rao", status: "Active", payment: "Overdue", balance: 8000, attendance: 64, progress: 45, avgScore: 62, joined: "2026-11-18" },
    { id: "STU-104", name: "Sneha Kulkarni", email: "sneha@example.com", phone: "+91 97650 44556", course: "Swing Trading Lab", batch: "Batch C", teacher: "Arjun Verma", status: "Past", payment: "Paid", balance: 0, attendance: 96, progress: 100, avgScore: 94, joined: "2026-08-05" },
  ],
  teachers: [
    { id: "TCH-201", name: "Vikram Rao", email: "vikram@academy.in", expertise: "Price Action & Market Structure", status: "Active", courses: ["Price Action Mastery"], batches: ["Batch A"], studentsCount: 28 },
    { id: "TCH-202", name: "Neha Kapoor", email: "neha@academy.in", expertise: "Options Greeks & Volatility", status: "Active", courses: ["Options & Hedging"], batches: ["Batch B"], studentsCount: 19 },
    { id: "TCH-203", name: "Arjun Verma", email: "arjun@academy.in", expertise: "Swing & Positional Systems", status: "Inactive", courses: ["Swing Trading Lab"], batches: ["Batch C"], studentsCount: 12 },
  ],
  teacherInstructions: [
    { id: "INS-1", teacher: "Vikram Rao", subject: "Upload Week 4 Nifty Replay", status: "Replied", message: "Please upload 200-candle CSV for Friday session.", reply: "Uploaded and ready for review." },
    { id: "INS-2", teacher: "Neha Kapoor", subject: "Batch B Doubt Clearing", status: "Sent", message: "Add 30 mins Q&A at the end of Thursday class.", reply: "" },
  ],
  teacherTickets: [
    { id: "TKT-301", teacher: "Vikram Rao", title: "Google Meet recording link missing", priority: "High", status: "Open" },
    { id: "TKT-302", teacher: "Neha Kapoor", title: "Need Pro simulator access for demo", priority: "Medium", status: "Resolved" },
  ],
  admins: [
    { id: "ADM-01", name: "Karan Shah", email: "karan@academy.in", role: "Super Admin", status: "Active" },
    { id: "ADM-02", name: "Meera Iyer", email: "meera@academy.in", role: "Operations Admin", status: "Active" },
  ],
  adminMessages: [
    { id: "MSG-1", from: "Karan Shah", to: "Meera Iyer", text: "Please verify pending UPI payments before 6 PM.", reply: "Done, 2 verified and 1 reminder sent." },
  ],
  courses: [
    { id: "CRS-01", title: "Price Action Mastery", category: "Price Action", teacher: "Vikram Rao", status: "Live", enrolled: 42, completed: 29, classesHeld: 18, revenue: 336000, outstanding: 12500, batches: ["Batch A", "Batch D"], books: ["Market Structure Handbook"] },
    { id: "CRS-02", title: "Options & Hedging", category: "Options & Hedging", teacher: "Neha Kapoor", status: "Live", enrolled: 26, completed: 14, classesHeld: 11, revenue: 260000, outstanding: 18000, batches: ["Batch B"], books: ["Risk & Position Sizing"] },
    { id: "CRS-03", title: "Swing Trading Lab", category: "Swing Trading", teacher: "Arjun Verma", status: "Ended", enrolled: 35, completed: 33, classesHeld: 24, revenue: 210000, outstanding: 0, batches: ["Batch C"], books: ["Candlestick Psychology"] },
  ],
  courseProposals: [
    { id: "PRP-01", title: "Scalping Orderflow Bootcamp", teacher: "Vikram Rao", category: "Intraday Momentum", status: "Pending" },
    { id: "PRP-02", title: "Expiry Iron Condor Workshop", teacher: "Neha Kapoor", category: "Options & Hedging", status: "Pending" },
  ],
  lessons: [
    { id: "LES-01", course: "Price Action Mastery", module: "Module 1: Structure", title: "Higher Highs & Breakouts", type: "Video + CSV", status: "Published", required: true, downloads: true, comments: true },
    { id: "LES-02", course: "Price Action Mastery", module: "Module 2: Supply & Demand", title: "Pin Bar & Rejection Zones", type: "PDF + Quiz", status: "Pending Review", required: true, downloads: false, comments: true },
    { id: "LES-03", course: "Options & Hedging", module: "Module 1: Greeks", title: "Delta & Theta Decay", type: "Worksheet", status: "Draft", required: false, downloads: true, comments: false },
  ],
  resources: [
    { id: "RES-01", name: "Market Structure Handbook.pdf", course: "Price Action Mastery", kind: "Book", size: "4.2 MB" },
    { id: "RES-02", name: "Nifty_5m_Practice.csv", course: "Price Action Mastery", kind: "Dataset", size: "180 KB" },
    { id: "RES-03", name: "Options Payoff Sheet.xlsx", course: "Options & Hedging", kind: "Worksheet", size: "95 KB" },
  ],
  strategies: [
    { id: "STR-01", name: "Opening Range Breakout", author: "Vikram Rao", version: "v1.4", status: "Approved", entry: "15m High Break + Volume > 1.5x", exit: "Trailing VWAP", risk: "1% per trade", target: "1:2.5 RR" },
    { id: "STR-02", name: "Pin Bar Reversal", author: "Neha Kapoor", version: "v1.1", status: "Pending", entry: "Lower wick > 2x body at support", exit: "Opposite swing high", risk: "0.75% per trade", target: "1:2 RR" },
    { id: "STR-03", name: "Gap Fill Fade", author: "Arjun Verma", version: "v0.9", status: "Draft", entry: "Gap > 1.2% fades below open", exit: "Previous close", risk: "1% per trade", target: "1:1.5 RR" },
  ],
  rules: [
    { id: "RUL-01", name: "Price Breakout", category: "Momentum", condition: "Close > Highest(High, 20)" },
    { id: "RUL-02", name: "Volume Surge", category: "Volume", condition: "Volume > 1.5 * SMA(Volume, 10)" },
    { id: "RUL-03", name: "Pin Bar Wick", category: "Candlestick", condition: "LowerWick >= 2 * Body" },
  ],
  strategyPacks: [
    { id: "PCK-01", name: "Intraday Starter Pack", strategies: ["Opening Range Breakout", "Pin Bar Reversal"] },
  ],
  teacherSuggestions: [
    { id: "SUG-01", teacher: "Vikram Rao", strategy: "Opening Range Breakout", note: "Add NIFTY 50 filter above 20 EMA.", reply: "" },
  ],
  simulator: {
    free: { label: "Free Plan", stocksLimit: 5, strategiesLimit: 2, dailyTrades: 10, backtest: true, forwardTest: false, liveReplay: false },
    pro: { label: "Pro Plan", stocksLimit: 100, strategiesLimit: 25, dailyTrades: 200, backtest: true, forwardTest: true, liveReplay: true },
  },
  classes: [
    { id: "CLS-01", title: "Live Nifty Structure Review", course: "Price Action Mastery", batch: "Batch A", teacher: "Vikram Rao", day: "Mon", time: "19:00", status: "Upcoming", enrolled: 28, attended: 25, capacity: 40, chat: true, recording: true, reminder: "30 mins before" },
    { id: "CLS-02", title: "Weekly Expiry Hedging", course: "Options & Hedging", batch: "Batch B", teacher: "Neha Kapoor", day: "Wed", time: "20:00", status: "Live", enrolled: 19, attended: 17, capacity: 30, chat: true, recording: true, reminder: "15 mins before" },
    { id: "CLS-03", title: "Swing Trade Post-Mortem", course: "Swing Trading Lab", batch: "Batch C", teacher: "Arjun Verma", day: "Fri", time: "18:30", status: "Completed", enrolled: 33, attended: 31, capacity: 40, chat: false, recording: true, reminder: "1 hour before" },
  ],
  assignments: [
    { id: "ASG-01", title: "Spot 5 Breakout Candles", course: "Price Action Mastery", module: "Module 1", due: "2027-01-04", marks: 50, status: "Live", completed: 22, pending: 6 },
    { id: "ASG-02", title: "Option Payoff Diagram", course: "Options & Hedging", module: "Module 1", due: "2027-01-08", marks: 100, status: "Scheduled", completed: 0, pending: 19 },
    { id: "ASG-03", title: "Risk Sizing Quiz", course: "Swing Trading Lab", module: "Module 2", due: "2026-12-20", marks: 40, status: "Closed", completed: 31, pending: 2 },
  ],
  submissions: [
    { id: "SUB-01", assignmentId: "ASG-01", student: "Aarav Mehta", score: 46, status: "Submitted", notes: "Identified all 5 breakouts with volume confirmation." },
    { id: "SUB-02", assignmentId: "ASG-01", student: "Priya Nair", score: null, status: "Pending", notes: "Reminder not sent yet." },
    { id: "SUB-03", assignmentId: "ASG-01", student: "Rohan Das", score: 34, status: "Submitted", notes: "Missed candle #3 stop-loss placement." },
  ],
  payments: [
    { id: "PAY-501", student: "Priya Nair", course: "Options & Hedging", amount: 4500, mode: "UPI", date: "2026-12-29", status: "Pending" },
    { id: "PAY-502", student: "Rohan Das", course: "Price Action Mastery", amount: 8000, mode: "Bank Transfer", date: "2026-12-22", status: "Overdue" },
    { id: "PAY-503", student: "Aarav Mehta", course: "Price Action Mastery", amount: 12000, mode: "Card", date: "2026-12-20", status: "Paid" },
    { id: "PAY-504", student: "Sneha Kulkarni", course: "Swing Trading Lab", amount: 9500, mode: "UPI", date: "2026-12-15", status: "Paid" },
  ],
  plans: [
    { id: "PLN-01", name: "Free Starter", price: 0, duration: "Unlimited", limit: "5 stocks · Backtest only", activeUsers: 120 },
    { id: "PLN-02", name: "Pro Monthly", price: 1499, duration: "30 days", limit: "100 stocks · Full Simulator", activeUsers: 58 },
    { id: "PLN-03", name: "Academy Annual", price: 12999, duration: "365 days", limit: "All Courses + Pro Simulator", activeUsers: 34 },
  ],
  subscriptions: [
    { id: "SUBS-01", student: "Aarav Mehta", plan: "Academy Annual", status: "Active", expires: "2027-10-12", autoRenew: true },
    { id: "SUBS-02", student: "Priya Nair", plan: "Pro Monthly", status: "Expiring", expires: "2027-01-03", autoRenew: false },
    { id: "SUBS-03", student: "Rohan Das", plan: "Pro Monthly", status: "Expired", expires: "2026-12-25", autoRenew: false },
  ],
  certificates: [
    { id: "CERT-2026-001", student: "Sneha Kulkarni", course: "Swing Trading Lab", template: "Gold Executive", status: "Issued", issuedOn: "2026-12-21" },
    { id: "CERT-2026-002", student: "Aarav Mehta", course: "Price Action Mastery", template: "Classic Blue", status: "Pending", issuedOn: "—" },
  ],
  approvals: [
    { id: "APR-01", type: "Course Proposal", title: "Scalping Orderflow Bootcamp", submittedBy: "Vikram Rao", status: "Pending", comment: "" },
    { id: "APR-02", type: "Lesson", title: "Pin Bar & Rejection Zones", submittedBy: "Vikram Rao", status: "Pending", comment: "" },
    { id: "APR-03", type: "Strategy", title: "Pin Bar Reversal v1.1", submittedBy: "Neha Kapoor", status: "Pending", comment: "" },
    { id: "APR-04", type: "Payment", title: "UPI ₹4,500 — Priya Nair", submittedBy: "Priya Nair", status: "Pending", comment: "" },
  ],
  revenueSeries: [
    { month: "Aug", students: 42, revenue: 185000 },
    { month: "Sep", students: 58, revenue: 240000 },
    { month: "Oct", students: 76, revenue: 315000 },
    { month: "Nov", students: 91, revenue: 390000 },
    { month: "Dec", students: 103, revenue: 465000 },
  ],
  roles: [
    { role: "Super Admin", permissions: "Full portal access, backups, billing, roles" },
    { role: "Teacher", permissions: "Courses, lessons, live classes, assignments, strategies" },
    { role: "Student", permissions: "Enrolled courses, simulator, assignments, certificates" },
  ],
};
