// Exam routine: edit this file (in BOTH folders) for the next exam.
const EXAM = "3rd Terminal Examination 2083";
const ST = ["Not received","Received","Typing","Checking","Ready","Not needed"];
const CLASSES = ["Nursery","LKG","UKG","Class 1","Class 2","Class 3","Class 4","Class 5","Class 6"];
const DAYS = ["22 Poush, Wed","23 Poush, Thu","24 Poush, Fri","25 Poush, Sat","28 Poush, Tue","29 Poush, Wed","30 Poush, Thu"];
const A = ["English","Nepali","Math"];
const up = s => ["English + Grammar","Nepali + Byakaran","Math","Science",s,"Computer"];
const ROUTINE = [ // null = no written paper that day
  [...A,null,null,null,null],
  [...A,"Science",null,null,null],
  [...A,"Science","Social","Drawing",null],
  ...Array(5).fill([...up("Serophero"),"G.K. + Conversation"]),
  [...up("Samajik"),"Health"]
];
const FIRST = "2027-01-06"; // first exam day in AD (22 Poush 2083)
