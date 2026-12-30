export const INITIAL_STUDENT_DATA = {
  student: {
    id: "STU-101",
    name: "Aarav Mehta",
    username: "aarav",
    email: "aarav@example.com",
    phone: "+91 98201 11223",
    plan: "Free",
    virtualCapital: 500000,
    twoFactor: true,
    joined: "2026-10-12",
  },
  catalogue: [
    { id: "CAT-1", title: "Price Action Mastery", category: "Price Action", modules: 4, lessons: 12, fee: 8000, enrolled: true },
    { id: "CAT-2", title: "Intraday Momentum Lab", category: "Intraday Momentum", modules: 3, lessons: 9, fee: 6500, enrolled: true },
    { id: "CAT-3", title: "Options & Hedging", category: "Options & Hedging", modules: 5, lessons: 15, fee: 9500, enrolled: false },
  ],
  books: [
    { id: "BK-1", title: "Market Structure Handbook", author: "Vikram Rao", category: "Trading", price: 599, tag: "Bestseller" },
    { id: "BK-2", title: "Candlestick Psychology", author: "Neha Kapoor", category: "Investing", price: 499, tag: "Illustrated" },
    { id: "BK-3", title: "Risk & Position Sizing", author: "Arjun Verma", category: "Personal Development", price: 449, tag: "Workbook" },
  ],
  announcements: [
    { title: "January Live Cohort Opens", date: "2026-12-30", detail: "Evening Price Action doubt session starts at 7:00 PM IST." },
    { title: "Pro Simulator 5m Replay", date: "2026-12-28", detail: "Pro members now get 100+ NSE stocks and extended backtests." },
  ],
  reviews: [
    { student: "Sneha Kulkarni", rating: 5, text: "Structured modules and clear chart replay assignments." },
    { student: "Priya Nair", rating: 5, text: "Position size calculator and strategy feedback helped my discipline." },
  ],
  notifications: [
    { id: "SN-1", text: "Live Nifty Structure Review starts today at 19:00 IST.", read: false },
    { id: "SN-2", text: "Assignment 'Spot 5 Breakout Candles' graded: 46/50 (A).", read: false },
  ],
  courses: [
    {
      id: "CRS-01", title: "Price Action Mastery", category: "Price Action", level: "Intermediate",
      duration: "6 hrs", progress: 75, recentOrder: 1, certificateEarned: false,
      modules: [
        {
          name: "Module 1: Market Structure",
          lessons: [
            { id: "L-101", title: "Higher Highs & Swing Lows", duration: "18 min", completed: true, understood: true, locked: false, overview: "Identify clean uptrends, downtrends, and structural shifts.", takeaways: ["Mark swing highs/lows on 15m", "Wait for candle close confirmation"], notes: "Focus on body close above prior swing.", comments: ["Vikram Rao: Great question on wicks vs closes!"] },
            { id: "L-102", title: "Breakout Volume Confirmation", duration: "22 min", completed: true, understood: true, locked: false, overview: "Filter false breakouts using 1.5x average volume.", takeaways: ["Avoid low-volume breakout traps", "Compare breakout bar range"], notes: "", comments: [] },
          ],
        },
        {
          name: "Module 2: Supply & Demand",
          lessons: [
            { id: "L-103", title: "Pin Bar & Rejection Zones", duration: "24 min", completed: false, understood: false, locked: false, overview: "Spot institutional rejection wicks at key demand zones.", takeaways: ["Lower wick >= 2x candle body", "Place stop below wick low"], notes: "Review Nifty 10:15 example.", comments: [] },
            { id: "L-104", title: "Multi-Timeframe Confluence", duration: "26 min", completed: false, understood: false, locked: true, overview: "Align 1H trend with 5m entry triggers.", takeaways: ["Top-down bias first"], notes: "", comments: [] },
          ],
        },
      ],
    },
    {
      id: "CRS-02", title: "Intraday Momentum Lab", category: "Intraday Momentum", level: "Beginner",
      duration: "4.5 hrs", progress: 100, recentOrder: 2, certificateEarned: true,
      modules: [
        {
          name: "Module 1: Opening Range",
          lessons: [
            { id: "L-201", title: "15-Minute ORB Setup", duration: "20 min", completed: true, understood: true, locked: false, overview: "Trade morning momentum breakouts with strict risk.", takeaways: ["Wait for first 15m range"], notes: "", comments: [] },
          ],
        },
      ],
    },
  ],
  materials: [
    { id: "MAT-1", course: "Price Action Mastery", lesson: "Higher Highs & Swing Lows", title: "Structure_Checklist.pdf", type: "PDF", size: "1.8 MB", downloads: 14 },
    { id: "MAT-2", course: "Price Action Mastery", lesson: "Breakout Volume Confirmation", title: "Nifty_5m_Practice.csv", type: "Spreadsheet", size: "180 KB", downloads: 22 },
    { id: "MAT-3", course: "Price Action Mastery", lesson: "Pin Bar & Rejection Zones", title: "Daily_Trade_Plan_Template.xlsx", type: "Template", size: "95 KB", downloads: 19 },
    { id: "MAT-4", course: "Intraday Momentum Lab", lesson: "15-Minute ORB Setup", title: "Intraday_Breakout_Pack.json", type: "Strategy Pack", size: "42 KB", downloads: 11 },
  ],
  classes: [
    { id: "CLS-01", title: "Live Nifty Structure Review", course: "Price Action Mastery", module: "Module 2", trainer: "Vikram Rao", format: "Online", date: "2026-12-30", start: "19:00", end: "20:00", status: "Live", reminded: true, recording: false, materials: "Structure_Checklist.pdf" },
    { id: "CLS-02", title: "Opening Range Doubt Session", course: "Intraday Momentum Lab", module: "Module 1", trainer: "Vikram Rao", format: "Online", date: "2027-01-02", start: "20:00", end: "21:00", status: "Upcoming", reminded: false, recording: false, materials: "Nifty_5m_Practice.csv" },
    { id: "CLS-03", title: "Breakout Volume Recap", course: "Price Action Mastery", module: "Module 1", trainer: "Vikram Rao", format: "Online", date: "2026-12-26", start: "19:00", end: "20:00", status: "Completed", reminded: false, recording: true, materials: "Nifty_5m_Practice.csv" },
  ],
  assignments: [
    { id: "ASG-01", title: "Spot 5 Breakout Candles", course: "Price Action Mastery", lesson: "Breakout Volume Confirmation", due: "2027-01-04", maxMarks: 50, type: "Practice", status: "Graded", marks: 46, grade: "A", feedback: "Clean structure markings.", answerText: "Marked 5 high-volume breakouts.", file: "breakouts_aarav.pdf", releasedAnswer: "Look for close > 20-bar high with volume >= 1.5x.", allowResubmit: true },
    { id: "ASG-02", title: "Pin Bar Zone Identification", course: "Price Action Mastery", lesson: "Pin Bar & Rejection Zones", due: "2027-01-09", maxMarks: 40, type: "Quiz", status: "Pending", marks: null, grade: "—", feedback: "", answerText: "", file: "", releasedAnswer: "Available after grading.", allowResubmit: true },
  ],
  certificates: [
    { id: "CERT-2026-108", course: "Intraday Momentum Lab", issuedOn: "2026-12-22", status: "Issued" },
  ],
  payments: [
    { id: "PAY-701", item: "Price Action Mastery", amount: 8000, date: "2026-10-12", mode: "UPI", status: "Paid" },
    { id: "PAY-702", item: "Intraday Momentum Lab", amount: 6500, date: "2026-11-05", mode: "Card", status: "Paid" },
    { id: "PAY-703", item: "Options & Hedging (Course Fee)", amount: 9500, date: "2026-12-30", mode: "Pending", status: "Pending" },
  ],
  simStocks: [
    { symbol: "RELIANCE", segment: "Equity", price: 1284.50, changePct: 1.24, proOnly: false },
    { symbol: "TCS", segment: "Equity", price: 4128.20, changePct: -0.45, proOnly: false },
    { symbol: "INFY", segment: "Equity", price: 1912.80, changePct: 0.88, proOnly: false },
    { symbol: "HDFCBANK", segment: "Equity", price: 1765.10, changePct: 0.62, proOnly: false },
    { symbol: "NIFTY 50", segment: "Index", price: 24180.40, changePct: 0.54, proOnly: false },
    { symbol: "BANKNIFTY", segment: "Index", price: 51840.00, changePct: -0.32, proOnly: true },
    { symbol: "TATAMOTORS", segment: "Equity", price: 768.40, changePct: 1.95, proOnly: true },
  ],
  simStrategies: [
    { id: "ST-1", name: "Opening Range Breakout", proOnly: false, rules: "Trend: Above VWAP · Entry: 15m High Break · SL: 0.8% · Target: 2.0%" },
    { id: "ST-2", name: "Pin Bar Reversal", proOnly: false, rules: "Trend: Support zone · Entry: Lower wick >= 2x body · SL: 0.7% · Target: 1.8%" },
    { id: "ST-3", name: "Volume Surge Momentum", proOnly: false, rules: "Trend: HH/HL · Entry: Volume > 1.5x SMA10 · SL: 1.0% · Target: 2.2%" },
    { id: "ST-4", name: "Gap Fill Fade", proOnly: false, rules: "Trend: Overextended open · Entry: Break below ORL · SL: 0.6% · Target: 1.4%" },
    { id: "ST-5", name: "Liquidity Sweep Pro", proOnly: true, rules: "Trend: Institutional sweep · Entry: Reclaim prior day low · SL: 0.5% · Target: 2.5%" },
  ],
  openTrades: [
    { id: "TRD-201", symbol: "RELIANCE", segment: "Equity", side: "Buy", qty: 20, entry: 1278.00, sl: 1265.00, target: 1304.00, strategy: "Opening Range Breakout", openedAt: "2026-12-30 10:15" },
  ],
  tradeHistory: [
    { id: "TRD-198", date: "2026-12-29", symbol: "NIFTY 50", segment: "Index", side: "Buy", qty: 50, entry: 24050.00, exit: 24140.00, sl: 23990.00, target: 24150.00, strategy: "Opening Range Breakout", pnl: 4500.00, pnlPct: 0.37, outcome: "Win" },
    { id: "TRD-197", date: "2026-12-27", symbol: "TCS", segment: "Equity", side: "Sell", qty: 10, entry: 4145.00, exit: 4168.00, sl: 4168.00, target: 4100.00, strategy: "Gap Fill Fade", pnl: -230.00, pnlPct: -0.55, outcome: "Loss" },
    { id: "TRD-196", date: "2026-12-24", symbol: "INFY", segment: "Equity", side: "Buy", qty: 25, entry: 1882.00, exit: 1906.00, sl: 1868.00, target: 1908.00, strategy: "Pin Bar Reversal", pnl: 600.00, pnlPct: 1.28, outcome: "Win" },
  ],
};
