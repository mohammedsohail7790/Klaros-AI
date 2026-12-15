/* MedLuxe Travel content. Plain data; main.js renders it. */
(function(){
  var C = {
    tr: { name: "Turkey",      cities: "Istanbul, Antalya, Bursa, Ankara", save: "50–70%", note: "typical saving vs US" },
    th: { name: "Thailand",    cities: "Bangkok, Phuket",                  save: "50–70%", note: "typical saving vs US" },
    kr: { name: "South Korea", cities: "Seoul",                            save: "Varies", note: "quoted by clinic" },
    cn: { name: "China",      cities: "Shanghai, Beijing",                save: "40–60%", note: "typical saving vs US" }
  };
  var LISTED = {
    tr: ["Memorial Şişli Hospital", "Medical Park Hospitals Group", "Natural Clinic", "ClinicExpert", "Smile Hair Clinic", "Dental Bosphorus"],
    th: ["Bumrungrad International", "Bangkok International Dental Center", "Apex Medical Center", "Masterpiece Hospital", "KCosmed Clinic"],
    kr: ["ID Hospital", "JK Plastic Surgery Center", "BANOBAGI Dermatology & Plastic Surgery", "DA Plastic Surgery", "Marble Plastic Surgery"],
    cn: ["Shanghai Ninth People's Hospital", "Beijing United Family Hospital", "Shanghai KFX Medical Cosmetic Clinic", "Alpha Dental Care"]
  };
  var T = {
    dental: { label: "Dental", order: ["tr", "th", "cn", "kr"], why: {
      tr: "Antalya and Istanbul pair dental work with recovery on the coast or in the city.",
      th: "Known for dental and cosmetic care, with recovery in Bangkok or Phuket.",
      cn: "Western-managed hospitals and dental networks in Shanghai and Beijing, built on digital dentistry rather than the lowest price.",
      kr: "Best known for cosmetic surgery, so dental packages are less common."
    }},
    hair: { label: "Hair transplant", order: ["tr", "th", "kr", "cn"], why: {
      tr: "Roughly half of Turkey's medical visitors come for hair transplants, so clinics here handle them at volume.",
      th: "Less of a specialty than in Turkey, with the option to recover in Bangkok or Phuket.",
      kr: "Offered by Seoul cosmetic clinics, usually alongside other procedures.",
      cn: "Not a hair-transplant specialty destination; handled within a larger hospital rather than a dedicated clinic."
    }},
    aesthetic: { label: "Aesthetic surgery", order: ["kr", "tr", "cn", "th"], why: {
      kr: "The global centre of plastic and cosmetic surgery, built on K-beauty.",
      tr: "Istanbul surgeons for rhinoplasty and body contouring at 50–70% below US prices.",
      cn: "Academic hospitals built for complex and revision cases that other destinations decline.",
      th: "Cosmetic procedures at JCI-accredited hospitals, with resort-style recovery."
    }}
  };
  var H = [
    { n: "Memorial Şişli Hospital",    c: "tr", city: "Istanbul", t: "Multispecialty hospital", d: "Flagship Memorial Healthcare Group hospital; Turkey's first JCI-accredited facility, with a 24/7 airport patient office, robotic surgery and IVF programs." },
    { n: "Medical Park Hospitals Group", c: "tr", city: "Istanbul, Antalya, İzmir, Ankara", t: "Hospital network (28+ hospitals, MLP Care)", d: "Turkey's largest healthcare group, with JCI-accredited flagships in Göztepe and Antalya, university-affiliated teaching hospitals, and multi-city package pricing." },
    { n: "Natural Clinic",             c: "tr", city: "Istanbul", t: "Aesthetic medical center", d: "Purpose-built international aesthetic hub running 150+ procedures daily, with its own Natural Suites accommodation for integrated recovery." },
    { n: "ClinicExpert",               c: "tr", city: "Istanbul", t: "Aesthetic medical center", d: "10+ years of dedicated health tourism experience, with streamlined surgical teams for international aesthetic patients." },
    { n: "Smile Hair Clinic",          c: "tr", city: "Istanbul", t: "Boutique hair restoration clinic", d: "Doctor-founded and doctor-led, in a dedicated 7-story building; known for its trademarked True Planning protocol and Sapphire FUE/DHI." },
    { n: "Dental Bosphorus",           c: "tr", city: "Istanbul", t: "Boutique dental center", d: "100% focused on cosmetic dentistry and implantology, with its own in-house CAD/CAM digital dental lab for same-day ceramic milling." },
    { n: "Bumrungrad International",  c: "th", city: "Bangkok",  t: "Multispecialty hospital", d: "The global gold standard of medical tourism; treats 520,000+ international patients a year, JCI-accredited since 2002 with a dedicated airport transit desk." },
    { n: "Bangkok International Dental Center", c: "th", city: "Bangkok", t: "Dental hospital complex", d: "Thailand's first standalone JCI-accredited dental center, with its own in-house CAD/CAM ceramic lab and 40+ overseas-trained specialists." },
    { n: "Apex Medical Center",        c: "th", city: "Bangkok & Phuket", t: "Cosmetic, hair & anti-aging center", d: "JCI-accredited ambulatory surgery center founded by Dr. Nantapat Supapannachart; a Southeast Asian pioneer in ARTAS robotic hair transplants and non-invasive aesthetics." },
    { n: "Masterpiece Hospital",       c: "th", city: "Bangkok", t: "Boutique aesthetic surgery hospital", d: "Famous across Southeast Asia for celebrity and influencer clientele; a full-scale aesthetic hospital known for Asian facial sculpting and VASER body contouring." },
    { n: "KCosmed Clinic",             c: "th", city: "Bangkok", t: "Boutique plastic surgery clinic", d: "Surgeon-led by Dr. Premyot Jittorntrum, with one-on-one personalized care instead of a high-volume model; known for natural facial and breast surgery results." },
    { n: "ID Hospital",               c: "kr", city: "Seoul",    t: "18-story plastic & jaw surgery hospital", d: "Founded by Dr. Park Sang-hoon; pioneer of No-Tie Two-Jaw and V-Line jaw surgery, treating foreign patients from 50+ countries." },
    { n: "JK Plastic Surgery Center", c: "kr", city: "Seoul (Gangnam)", t: "Flagship cosmetic surgery center", d: "Founded 1998 by Dr. Joo-Kwon; first KAHF-accredited clinic for foreign patients, with a 25+ year zero-malpractice safety record." },
    { n: "BANOBAGI Dermatology & Plastic Surgery", c: "kr", city: "Seoul (Gangnam)", t: "Plastic surgery, dermatology & stem cell center", d: "Founded 2000 by four SNU-trained surgeons; known for stem-cell-enhanced hair transplants and its Real-Name Surgeon System." },
    { n: "DA Plastic Surgery",        c: "kr", city: "Seoul (Gangnam)", t: "Boutique aesthetic surgery center", d: "Founded by Dr. Lee Sang-woo; known for its \"Natural-Fit\" philosophy and patented facial contouring techniques that avoid an over-operated look." },
    { n: "Marble Plastic Surgery",    c: "kr", city: "Seoul (Gangnam)", t: "Boutique plastic surgery clinic", d: "Operates a strict 100% Real-Name Surgical System with zero shadow surgeons; known for signature Marble Natural Rhinoplasty and breast augmentation." },
    { n: "Shanghai Ninth People's Hospital", c: "cn", city: "Shanghai", t: "University teaching hospital", d: "China's #1-ranked plastic surgery hospital (Shanghai Jiao Tong University); national referral center for complex and revision surgery, 50,000+ cases a year." },
    { n: "Beijing United Family Hospital", c: "cn", city: "Beijing", t: "Western-managed private hospital", d: "Founded 1997; China's pioneer international private hospital network, JCI-accredited with Western-trained, English-speaking surgeons and full ICU support." },
    { n: "Shanghai KFX Medical Cosmetic Clinic", c: "cn", city: "Shanghai (Jing'an)", t: "Boutique non-surgical aesthetic clinic", d: "Expat-focused, bilingual clinic specializing in non-surgical facial sculpting, laser and energy-based devices, and a subtle \"natural refinement\" philosophy." },
    { n: "Alpha Dental Care",         c: "cn", city: "Shanghai (Pudong & Puxi)", t: "International boutique dental network", d: "Built on Singaporean and Western clinical standards, with an international multilingual dentist team and its own CAD/CAM digital dentistry setup." }
  ];
  var D = [
    { n: "Orhan Babuccu, MD", c: "tr", spec: "Plastic & reconstructive surgeon", bio: "Memorial Şişli Hospital, Istanbul. Board-certified in high-definition body contouring, facial feminization and complex revision rhinoplasty." },
    { n: "Park Sang-hoon, MD", c: "kr", spec: "Orthognathic & facial contouring surgeon", bio: "Founder & Chief Surgeon, ID Hospital, Seoul. Former professor at Seoul National University Hospital; pioneer of No-Tie Two-Jaw surgery." },
    { n: "Barn Jae-sang, MD", c: "kr", spec: "Anti-aging & body contouring surgeon", bio: "Co-Founder & Chief Surgeon, BANOBAGI, Seoul. Facelifts, body contouring, breast augmentation and stem cell rejuvenation." },
    { n: "Oh Chang-hyun, MD", c: "kr", spec: "Facial bone contouring surgeon", bio: "Co-Founder & Chief Surgeon, BANOBAGI, Seoul. Facial bone contouring, square jaw and zygoma reduction, Two-Jaw surgery." },
    { n: "Gökay Bilgin, MD", c: "tr", spec: "Hair transplant surgeon", bio: "Co-Founder, Smile Hair Clinic, Istanbul. ISHRS associate member; advanced Sapphire FUE and complex hairline design." },
    { n: "Mehmet Erdoğan, MD", c: "tr", spec: "Hair transplant surgeon", bio: "Co-Founder, Smile Hair Clinic, Istanbul. ISHRS associate member; high-density graft placement, donor area preservation, beard/mustache transplants." },
    { n: "Firdavs Ahmedov, MD", c: "tr", spec: "Hair transplant surgeon", bio: "Senior Surgeon, Smile Hair Clinic, Istanbul. DHI hair transplantation and body hair-to-scalp transplants." },
    { n: "Dr. Raweewat Maschamadol", c: "th", spec: "Aesthetic surgeon (Founder & CEO)", bio: "Founder & CEO, Masterpiece Hospital, Bangkok. Renowned figure in Thailand's medical aesthetics industry." },
    { n: "Dr. Premyot Jittorntrum", c: "th", spec: "Plastic surgeon (Founder & Chief Surgeon)", bio: "Founder & Chief Plastic Surgeon, KCosmed Clinic, Bangkok. Member of the Society of Plastic and Reconstructive Surgeons of Thailand and ISAPS." },
    { n: "Lee Sang-woo, MD", c: "kr", spec: "Facial bone contouring & orthognathic surgeon", bio: "Founder & Chief Plastic Surgeon, DA Plastic Surgery, Seoul. Former professor, Seoul National University Hospital; developer of Rigid-Fixation Cheekbone Reduction and Custom V-Line Jaw Sculpting." },
    { n: "Seo Il-bum, MD", c: "kr", spec: "Plastic surgeon (Founder & Chief Surgeon)", bio: "Founder & Chief Plastic Surgeon, Marble Plastic Surgery, Seoul. Member of the Korean Society of Plastic and Reconstructive Surgeons (KSPRS); natural facial plastic surgery and breast augmentation." },
    { n: "Prof. Li Qingfeng", c: "cn", spec: "Chief, Plastic & Reconstructive Surgery", bio: "Shanghai Ninth People's Hospital. Complex facial reconstruction, 3D-printed ear reconstruction, stem-cell-assisted tissue grafting." },
    { n: "Prof. Yixin Zhang", c: "cn", spec: "Chief, Reconstructive Microsurgery", bio: "Shanghai Ninth People's Hospital. \"Best Plastic Surgeon in China\"; ASRM Godina Fellow (USA). Microsurgical reconstruction and revision body/facial work." }
  ];
  var FAQ = [
    ["Is MedLuxe Travel a clinic or hospital?", "No. We're an independent concierge and referral service. We connect you with vetted providers; we don't perform procedures ourselves."],
    ["How is MedLuxe Travel free for me?", "We're paid a referral commission by the provider when you book through us, and we share a portion of that commission back to you as a discount. You pay the provider directly, never us."],
    ["Does the discount affect the quality of care I receive?", "Not at all. You receive the same procedure, the same surgeon and the same standard of care. The only difference is your price."],
    ["Can you guarantee a specific result or price?", "No. Final pricing and medical suitability are determined by the provider after consultation. We make sure you have the information to compare fairly."],
    ["How do I know a hospital is accredited?", "Look for Joint Commission International (JCI) accreditation and ask the hospital for its certificate. Turkey and Thailand each have dozens of JCI-accredited hospitals, and several of our listed hospitals in China hold JCI accreditation too. Accreditation covers the hospital, so also ask about your surgeon's own training and case history."],
    ["What can a quote leave out?", "Follow-up visits, extra hospital nights, translation, travel insurance and treatment for complications are the usual gaps. Ask for a written quote that lists exactly what is included and what is not."],
    ["Can I combine dental and cosmetic treatment in one trip?", "Often, yes. It depends on your health, how long each procedure takes to heal and what your surgeon recommends. Your surgeon should confirm the plan before you book flights."],
    ["Do I need a visa?", "It depends on your passport. As of early 2026, Turkey allows US, UK and most EU citizens to enter visa-free for up to 90 days, while some nationalities need an e-visa. Rules for Thailand, South Korea and China differ, and most nationalities need a visa for China, so check the official government site before you book."],
    ["Do you help with travel documents, visas and insurance?", "We provide guidance and checklists for your trip. For travel insurance and medical coverage, we recommend speaking with a qualified insurance advisor."],
    ["What if I have complications after I return home?", "We prioritize providers with structured aftercare and complication protocols, and we help coordinate follow-up communication. We'll walk you through exactly what your chosen provider offers before you book."]
  ];


  var DEST = {
    tr: { lead: "Turkey handles more medical travellers for hair transplants than anywhere else, and its cosmetic surgery clinics are built around short, well-organised patient trips.",
      known: "Hair transplants, cosmetic surgery and dental work, often in the same trip.", hubs: "Istanbul, Antalya, Bursa, Ankara",
      acc: "40+ JCI-accredited hospitals, plus the government-run Health Türkiye programme for international patients.",
      visa: "As of early 2026, most US, UK and EU passport holders can enter visa-free for up to 90 days; some nationalities need an e-visa. Check the official e-Visa site before booking.", trip: "4–10 days, depending on procedure." },
    th: { lead: "Thailand's hospitals are known for high service standards and English-speaking staff, and its resort destinations make for a more comfortable recovery.",
      known: "Cosmetic and dental care paired with resort-style recovery.", hubs: "Bangkok, Phuket",
      acc: "60+ JCI-accredited hospitals, several with dedicated international patient centres.",
      visa: "Many nationalities can enter visa-free or on arrival for short stays; rules vary by passport, so check Thailand's immigration site directly.", trip: "5–14 days, depending on procedure and recovery needs." },
    kr: { lead: "Seoul is the global reference point for cosmetic and facial surgery, with a dense cluster of specialist clinics in the Gangnam district.",
      known: "Plastic and cosmetic surgery, especially facial procedures.", hubs: "Seoul",
      acc: "Government-backed visa facilitation for medical travellers, plus multilingual patient coordinators at major clinics.",
      visa: "Requirements vary by passport; South Korea offers a dedicated medical visa (C-3-3) for longer stays tied to treatment.", trip: "7–14 days for most cosmetic procedures." },
    cn: { lead: "China rounds out our four destinations as the choice for Western-managed hospital standards and academic-hospital expertise, especially for complex or revision cases other clinics turn away.",
      known: "Complex and revision plastic/reconstructive surgery, craniofacial and maxillofacial sculpting, advanced stomatology.", hubs: "Shanghai, Beijing",
      acc: "Grade III Class A public teaching hospitals, affiliated with top medical universities (e.g. Shanghai Jiao Tong University).",
      visa: "Most nationalities need a visa for China; a dedicated International Medical Department can assist with appointment letters. Check China's official visa service before booking.", trip: "7–14 days for complex or revision procedures, depending on recovery." }
  };
  var TREAT = [
    { k: "dental", label: "Dental", lead: "Implants, veneers, crowns and full-mouth restorations, usually combined with a short stay near the coast or the clinic.",
      incl: "Dental implants, porcelain veneers, crowns, root canal treatment, and full-mouth rehabilitation using implant-supported bridges (sometimes called \"All-on-4\" or \"All-on-6\").",
      time: "Implants: 3–7 days for placement, with the final crown fitted on a second visit 3–6 months later once the bone has healed, or sooner with immediate-load techniques. Veneers and crowns: usually completed in a single 5–7 day trip.",
      best: [["tr", "Turkey leads on price and volume, pairing dental work with recovery in Antalya or Istanbul."], ["th", "Thailand is a solid middle option with resort-style recovery."], ["cn", "China suits patients who want Western-managed dental standards and digital smile design over the lowest possible price."]] },
    { k: "hair", label: "Hair transplant", lead: "Scalp, beard and eyebrow restoration, almost always a single procedure with a short recovery.",
      incl: "Follicular Unit Extraction (FUE) and Direct Hair Implantation (DHI), priced by graft count. Most clinics include the procedure, aftercare kit and a follow-up consultation in the package.",
      time: "The procedure itself takes 6–8 hours in one day. Visible shedding of the transplanted hairs is normal in the following weeks; new growth typically starts at 3–4 months, with full results at 12–18 months.",
      best: [["tr", "Turkey handles hair transplants at a scale no other destination matches, with clinics that do little else."], ["th", "Thailand offers it as a secondary option at its cosmetic clinics."], ["kr", "South Korea offers it as a secondary option at its cosmetic clinics."], ["cn", "China is not a hair-transplant specialty destination, so expect it to be handled within a larger hospital rather than a dedicated clinic."]] },
    { k: "aesthetic", label: "Aesthetic surgery", lead: "Rhinoplasty, breast and body procedures, facelifts and more, at hospitals and specialist cosmetic clinics.",
      incl: "Common procedures include rhinoplasty, breast augmentation or lift, tummy tuck, liposuction, facelift, and body contouring (including BBL). Packages vary widely in what they cover. Always ask whether a garment, drains, and the first follow-up visit are included.",
      time: "Most procedures need 7–14 days in-country for surgery, initial recovery and a post-op check before flying home. Some clinics offer multi-procedure packages, which your surgeon should confirm is safe for you.",
      best: [["kr", "South Korea is the global centre for cosmetic surgery, especially facial procedures."], ["tr", "Turkey offers a strong combination of surgeon experience and price for body and facial work."], ["cn", "China is the destination for complex or revision cases other surgeons have declined, backed by full academic-hospital infrastructure."]] }
  ];
  var STEPS = [
    ["Tell us your vision", "Your goals, budget, timeline and comfort with travelling, in a private no-obligation consultation.",
      "It starts with a private, no-obligation consultation. Share your goals, your budget range, your timeline and your comfort level with travelling. We listen first. You get a clear understanding of what is possible, what it typically costs at home and what it costs abroad, so you can see the real value before committing to anything."],
    ["We curate your options", "A shortlist of vetted providers compared on credentials, safety, outcomes and cost.",
      "We hand you a shortlist, not a list. For your specific procedure we compare vetted clinics and hospitals on surgeon credentials and specialization, facility standards and accreditation, patient outcomes and reviews, aftercare and complication support, total cost transparency and the destination experience."],
    ["Choose with confidence", "Ask your questions, go deeper with a virtual consultation, decide with no pressure.",
      "You review your options and ask questions, and we answer. When you want to go deeper, we arrange direct virtual consultations with the surgeons or specialists themselves. No pressure and no hidden agendas, just clarity and the freedom to choose the provider you feel best about."],
    ["Book and unlock your discount", "Book through MedLuxe Travel and we pass our referral commission back to you.",
      "When you book through MedLuxe Travel we receive a referral commission from the clinic or hospital, and we share that commission back with you as a discount on your procedure (amount confirmed at quote stage). The same procedure and the same provider at a lower price, applied to your final invoice."],
    ["We handle the journey", "Transfers, accommodation, translation and a 24/7 coordinator, where your package includes them.",
      "From the moment you say yes, your coordinator manages the details so you can focus on your recovery. Depending on your package this can include booking coordination, airport transfers, accommodation recommendations near your clinic, translation assistance, a 24/7 point of contact and pre-travel checklists."],
    ["Travel, transform, return", "You recover in comfort, and we stay in touch after you are home.",
      "You arrive, you are cared for, and you recover in comfort. We stay in touch after you return, because a concierge relationship does not end at discharge."]
  ];
  var WHY = [
    ["Vetted, not listed", "Every provider is screened for credentials, safety and outcomes, not just price."],
    ["Guidance you can trust", "We earn the same way whichever provider you choose, so our advice stays honest."],
    ["You save, not us", "Our referral commission becomes your discount, so your savings are built into the process."],
    ["Private end to end", "Transfers, recovery stays and a dedicated coordinator throughout."],
    ["Zero obligation", "Consultations, comparisons and quotes are free. You decide if, when and where."]
  ];
  var PILLARS = [
    ["A shortlist, not a list", "We compare accredited hospitals and surgeons on credentials, safety, outcomes and total cost, and recommend the ones that fit you."],
    ["One coordinator", "From your first message to your follow-up care, one person handles transfers, accommodation, translation and questions."],
    ["A lower price, by design", "Partner hospitals pay us a referral fee, and we pass a share back to you as a discount, confirmed in your written quote."]
  ];
  var TOP = [
    ["dental", "Dental", "Implants, veneers, crowns and full-mouth restorations."],
    ["hair", "Hair transplant", "Scalp, beard and eyebrow restoration with FUE and DHI."],
    ["aesthetic", "Aesthetic surgery", "Rhinoplasty, tummy tuck, facelift and breast procedures."]
  ];
  var FLAGSHIP = ["Memorial Şişli Hospital", "Bumrungrad International", "ID Hospital", "Shanghai Ninth People's Hospital"];

  window.MLX = { C: C, T: T, H: H, D: D, FAQ: FAQ, DEST: DEST, TREAT: TREAT, STEPS: STEPS, WHY: WHY, PILLARS: PILLARS, TOP: TOP, FLAGSHIP: FLAGSHIP,
    EMAIL: "info@medluxetravel.com", SITE: "www.medluxetravel.com", SOCIAL: "@medluxetravel" };
})();
