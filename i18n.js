// Nepali for the teacher portal. Subjects, classes and names stay as the school writes them.
(() => {
  let lang = "en";
  try { lang = localStorage.getItem("lang") || "en"; } catch {}
  const button = document.getElementById("lang");
  button.textContent = lang === "ne" ? "English" : "नेपाली";
  button.onclick = () => { try { localStorage.setItem("lang", lang === "ne" ? "en" : "ne"); } catch {} location.reload(); };
  if (lang !== "ne") return;
  document.documentElement.lang = "ne";
  const words = {
    "Select your name": "आफ्नो नाम छान्नुहोस्", "Tap your name to continue.": "अगाडि बढ्न आफ्नो नाममा थिच्नुहोस्।",
    "Principal": "प्रधानाध्यापक", "Vice Principal": "सहायक प्रधानाध्यापक", "Coordinator": "संयोजक", "Teacher": "शिक्षक",
    "Welcome": "स्वागत छ", "See my status": "मेरो स्थिति हेर्नुहोस्", "View all subjects": "सबै विषय हेर्नुहोस्", "View my subjects": "मेरा विषय हेर्नुहोस्", "Change teacher": "शिक्षक बदल्नुहोस्",
    "Not received": "प्राप्त भएको छैन", "Received": "प्राप्त भयो", "Typing": "टाइप हुँदैछ", "Checking": "जाँच हुँदैछ", "Ready": "तयार", "Not needed": "आवश्यक छैन",
    "All classes": "सबै कक्षा", "Any status": "सबै स्थिति", "By class": "कक्षा अनुसार", "By exam day": "परीक्षा दिन अनुसार", "Whole school": "सम्पूर्ण विद्यालय",
    "Who has given papers": "कसले प्रश्नपत्र बुझाए", "papers given": "प्रश्नपत्र बुझाइएको", "not given": "बुझाउन बाँकी",
    "days to submit marks": "दिन बाँकी: अंक बुझाउन", "days to result day": "दिन बाँकी: नतिजा प्रकाशन हुन", "Submit marks today": "आज अंक बुझाउनुहोस्", "Result day is today": "आज नतिजा प्रकाशन हुने दिन हो", "Marks date has passed": "अंक बुझाउने मिति नाघ्यो", "Results are published": "नतिजा प्रकाशित भयो",
    "Holiday calendar": "बिदा क्यालेन्डर", "Today": "आज", "Tomorrow": "भोलि", "School holiday": "विद्यालय बिदा", "Prithvi Jayanti": "पृथ्वी जयन्ती", "Maghe Sankranti": "माघे संक्रान्ति", "Classes resume": "कक्षा पुनः सञ्चालन", "Result day": "नतिजा प्रकाशन",
    "Enter your PIN": "आफ्नो PIN हाल्नुहोस्", "Sign in": "प्रवेश गर्नुहोस्", "Cancel": "रद्द गर्नुहोस्", "View question paper": "प्रश्नपत्र हेर्नुहोस्", "Close": "बन्द गर्नुहोस्",
    "Ask the office for a PIN to view this paper.": "यो प्रश्नपत्र हेर्न कार्यालयबाट PIN लिनुहोस्।",
    "Remove this photo": "यो फोटो हटाउनुहोस्", "Tap again to remove": "हटाउन फेरि थिच्नुहोस्",
    "History": "इतिहास", "Photo sent": "फोटो पठाइयो", "Send photos": "फोटो पठाउनुहोस्", "Send photos of your paper (up to 5 pages)": "आफ्नो प्रश्नपत्रको फोटो पठाउनुहोस् (बढीमा ५ पाना)", "Wrong PIN": "PIN मिलेन", "Ask the office to set your PIN.": "आफ्नो PIN का लागि कार्यालयमा भन्नुहोस्।",
    "Approve": "स्वीकृत", "Approved": "स्वीकृत भयो", "Needs correction": "सच्याउनुपर्ने", "Overdue": "म्याद नाघ्यो", "Due today": "आज अन्तिम दिन",
    "Today’s papers": "आजका प्रश्नपत्र", "Tomorrow’s papers": "भोलिका प्रश्नपत्र", "Next exam day": "अर्को परीक्षा दिन",
    "Question paper status system": "प्रश्नपत्र स्थिति प्रणाली"
  };
  const rules = [
    [/^(\d+) of (\d+) papers ready$/, "$2 मध्ये $1 प्रश्नपत्र तयार"], [/^(\d+)\/(\d+) ready$/, "$1/$2 तयार"],
    [/^Given (\d+) of (\d+)$/, "$2 मध्ये $1 बुझाइयो"], [/^(\d+) days left to submit$/, "बुझाउन $1 दिन बाँकी"],
    [/^View photos \((\d+)\)$/, "फोटो हेर्नुहोस् ($1)"], [/^in (\d+) days$/, "$1 दिनपछि"], [/^(\d+) not ready$/, "$1 तयार छैन"], [/^Welcome, (.*)$/, "स्वागत छ, $1"], [/^Papers for (.*)$/, "$1 का प्रश्नपत्र"],
    [/^You have (\d+) subject papers?\.$/, "तपाईंका $1 विषयका प्रश्नपत्र छन्।"], [/^Correction requested: (.*)$/, "सच्याउन पठाइयो: $1"]
  ];
  const convert = s => words[s] ?? rules.reduce((out, [re, to]) => out === s && re.test(s) ? s.replace(re, to) : out, s);
  const walk = () => {
    const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = nodes.nextNode());) {
      if (n.parentNode.closest("script,#lang")) continue;
      const next = convert(n.nodeValue);
      if (next !== n.nodeValue) n.nodeValue = next;
    }
  };
  new MutationObserver(walk).observe(document.body, { childList: true, subtree: true, characterData: true });
  walk();
})();
