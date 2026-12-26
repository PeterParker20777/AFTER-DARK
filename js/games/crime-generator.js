// AFTER DARK — CRIME SCENE case generator.
// Every case is built from hidden facts first, then clues are written to prove them:
//   * The culprit's stated alibi is false and a clue contradicts it (wet footprints).
//   * The culprit's hiding place holds the poison, matching a stain on the victim's glass.
//   * The glass was handled after it was poured, by someone at the table.
//   * Every innocent suspect has a witness confirming an alibi at another place.
// Because of that, the culprit is always the only suspect the evidence can reach.
// Pass an rng (e.g. a seeded generator) to make cases reproducible in tests.

const VICTIMS = [
  { en: "Adrian Blackwood", ar: "أدريان بلاكوود", house: { en: "BLACKWOOD MANOR", ar: "قصر بلاكوود" } },
  { en: "Henry Vance", ar: "هنري فانس", house: { en: "VANCE HALL", ar: "قاعة فانس" } },
  { en: "Leonard Hart", ar: "ليونارد هارت", house: { en: "HART ESTATE", ar: "فيلا هارت" } },
  { en: "Victor Lang", ar: "فيكتور لانغ", house: { en: "LANG HOUSE", ar: "بيت لانغ" } }
];

const FIRST_EN = ["Evelyn", "Marcus", "Clara", "Simon", "Nadia", "Julian", "Layla", "Karim", "Rania", "Tarek", "Sophie", "Omar"];
const FIRST_AR = ["إيفلين", "ماركوس", "كلارا", "سايمون", "نادية", "جوليان", "ليلى", "كريم", "رانيا", "طارق", "صوفي", "عمر"];
const LAST_EN = ["Vale", "Finch", "Reed", "Stone", "Moreau", "Kane", "Doyle", "Lark", "Ashford", "Winter"];
const LAST_AR = ["فيل", "فينش", "ريد", "ستون", "موريه", "كين", "دويل", "لارك", "أشفورد", "وينتر"];

const ROLES = [
  {
    key: "spouse", en: "The spouse", ar: "الزوجة/الزوج",
    motive: { en: v => `${v} planned to change his will and leave them with nothing.`, ar: v => `${v} كان ناوي يغيّر وصيته ويحرمهم من الميراث.` }
  },
  {
    key: "partner", en: "The business partner", ar: "شريك العمل",
    motive: { en: v => `${v} discovered a large sum missing from their company account.`, ar: v => `${v} اكتشف اختفاء مبلغ كبير من حساب الشركة.` }
  },
  {
    key: "assistant", en: "The personal assistant", ar: "المساعد الشخصي",
    motive: { en: v => `${v} was about to dismiss them after years of service.`, ar: v => `${v} كان ناوي يفصلهم بعد سنين شغل.` }
  },
  {
    key: "doctor", en: "The family doctor", ar: "طبيب العائلة",
    motive: { en: v => `${v} had found forged prescriptions bearing their signature.`, ar: v => `${v} اكتشف روشتات مزورة عليها توقيعهم.` }
  },
  {
    key: "nephew", en: "The nephew", ar: "ابن الأخ",
    motive: { en: v => `${v} had cut them out of the family trust last week.`, ar: v => `${v} كان شال اسمهم من الصندوق العائلي الأسبوع اللي فات.` }
  },
  {
    key: "chef", en: "The private chef", ar: "الشيف الخاص",
    motive: { en: v => `${v} publicly accused them of ruining a guest's dinner last year.`, ar: v => `${v} اتهمهم قدام الناس إنهم بوظوا عشا ضيف السنة اللي فاتت.` }
  },
  {
    key: "lawyer", en: "The family lawyer", ar: "محامي العائلة",
    motive: { en: v => `${v} had hired a rival firm to audit the lawyer's accounts.`, ar: v => `${v} كان جاب شركة منافسة تراجع حساباتهم.` }
  },
  {
    key: "gardener", en: "The estate manager", ar: "مدير الأملاك",
    motive: { en: v => `${v} had secretly sold part of the estate to a developer.`, ar: v => `${v} كان باع جزء من الأملاك لمطوّر عقاري من ورا ظهره.` }
  }
];

const PLACES = [
  { en: "conservatory", ar: "الحديقة الزجاجية" },
  { en: "west hall", ar: "الممر الغربي" },
  { en: "kitchen", ar: "المطبخ" },
  { en: "library", ar: "المكتبة" },
  { en: "study", ar: "المكتب" },
  { en: "terrace", ar: "التراس" },
  { en: "billiard room", ar: "غرفة البلياردو" },
  { en: "wine cellar", ar: "قبو النبيذ" }
];

const WITNESSES = [
  { en: "The butler", ar: "كبير الخدم" },
  { en: "The night maid", ar: "الخادمة" },
  { en: "The cook", ar: "الطباخ" },
  { en: "The chauffeur", ar: "السواق" }
];

const POISON_VIALS = [
  { en: "blue vial", ar: "زجاجة زرقاء صغيرة" },
  { en: "amber dropper bottle", ar: "زجاجة قطارة كهرمانية" },
  { en: "silver snuff tin", ar: "علبة فضية صغيرة" },
  { en: "green glass phial", ar: "قارورة زجاجية خضراء" }
];

const HIDING_PLACES = [
  { en: "travel case", ar: "شنطة السفر" },
  { en: "bedroom drawer", ar: "درج الأوضة" },
  { en: "coat pocket", ar: "جيب الجاكيت" }
];

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const shuffle = (rng, arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const clock = (minute, ar) => {
  const h = 23, m = String(minute).padStart(2, "0");
  return ar ? `11:${m} مساءً` : `11:${m} PM`;
};

export function generateCase({ lang = "en", rng = Math.random } = {}) {
  const ar = lang === "ar";
  const L = (en, arb) => (ar ? arb : en);

  // ---- hidden facts ----
  const victim = pick(rng, VICTIMS);
  const victimName = victim[L("en", "ar")];
  const victimHouse = victim.house[L("en", "ar")];

  const usedNames = new Set();
  const suspects = [];
  while (suspects.length < 4) {
    const en = `${pick(rng, FIRST_EN)} ${pick(rng, LAST_EN)}`;
    const arName = `${FIRST_AR[FIRST_EN.indexOf(en.split(" ")[0])]} ${LAST_AR[LAST_EN.indexOf(en.split(" ")[1])]}`;
    if (usedNames.has(en)) continue;
    usedNames.add(en);
    suspects.push({ en, ar: arName, role: null });
  }
  const roles = shuffle(rng, ROLES).slice(0, 4);
  suspects.forEach((s, i) => { s.role = roles[i]; });

  const culpritIndex = Math.floor(rng() * suspects.length);
  const culprit = suspects[culpritIndex];
  const culpritName = culprit[L("en", "ar")];

  const places = shuffle(rng, PLACES).slice(0, 4);
  const claimPlace = places[3];                       // where the culprit says they were
  const innocentIdx = suspects.map((_, i) => i).filter(i => i !== culpritIndex);
  innocentIdx.forEach((i, k) => { suspects[i].place = places[k]; });
  culprit.place = claimPlace;
  culprit.truePlace = null;                           // they were at the table

  const vial = pick(rng, POISON_VIALS);
  const hiding = pick(rng, HIDING_PLACES);
  const poisonMinute = 20 + Math.floor(rng() * 26);   // 23:20 – 23:45
  const watchMinute = 32;
  const trayMinute = poisonMinute + 2;

  const witnesses = shuffle(rng, WITNESSES);
  const tornLetterFor = suspects[innocentIdx[Math.floor(rng() * innocentIdx.length)]];

  // ---- clues ----
  const clues = [];
  innocentIdx.forEach((i, k) => {
    const s = suspects[i], w = witnesses[k], p = s.place;
    clues.push({
      title: L("A CONFIRMED ALIBI", "حجة متأكدة"),
      body: L(
        `${w.en} confirms ${s.en} was in the ${p.en} all evening, without a break.`,
        `${w.ar} أكد إن ${s.ar} كان في ${p.ar} طول السهرة.`
      )
    });
  });
  clues.push({
    title: L("THE WET SHOES", "الجزم المبلولة"),
    body: L(
      `Wet footprints lead from the ${claimPlace.en} to the dining room. The only pair of formal shoes still soaking wet belongs to ${culprit.en}.`,
      `آثار مياه مطر ماشية من ${claimPlace.ar} لغرفة الطعام. الجزمة الرسمية المبلولة الوحيدة بتاعة ${culprit.ar}.`
    )
  });
  clues.push({
    title: L("THE HIDDEN VIAL", "القارورة المخبية"),
    body: L(
      `A ${vial.en} was found hidden in ${culprit.en}'s ${hiding.en}. A matching stain marks the rim of ${victimName}'s glass.`,
      `${vial.ar} اتلاقت مخبية في ${hiding.ar} بتاعة ${culprit.ar}، ونفس اللون عليه أثر على حافة كاس ${victimName}.`
    )
  });
  clues.push({
    title: L("THE SILVER TRAY", "الصينية الفضية"),
    body: L(
      `The serving tray shows one smeared glass ring that matches ${victimName}'s glass. Someone lifted it after it was poured, around ${clock(trayMinute, false).slice(0, 5)}.`,
      `على الصينية دايرة كاس عليها مسحة، ومطابقة لكاس ${victimName}. حد رفعه بعد ما اتصب، حوالي ${clock(trayMinute, true).slice(0, 5)}.`
    )
  });
  clues.push({
    title: L("THE BROKEN WATCH", "الساعة المكسورة"),
    body: L(
      `A cracked pocket watch was found beneath ${victimName}'s chair, stopped at ${clock(watchMinute, false).slice(0, 5)}. The glass is clean, so it was probably damaged after the incident.`,
      `ساعة جيب مكسورة اتلاقت تحت كرسي ${victimName}، وقفت عند ${clock(watchMinute, true).slice(0, 5)}. الزجاج نضيف، فغالباً اتكسرت بعد الحادثة.`
    )
  });
  clues.push({
    title: L("THE TORN LETTER", "الجواب المتمزق"),
    body: L(
      `A torn letter in the study mentions ${tornLetterFor.en}'s debts. It gives a reason to dislike the victim, but places nobody at the table.`,
      `جواب متمزق في المكتب بيذكر ديون ${tornLetterFor.ar}. ده بيدي سبب، لكن مفيش فيه أي حد كان على الترابيزة.`
    )
  });

  // ---- statements and alibi text ----
  const statements = suspects.map((s, i) => {
    const isCulprit = i === culpritIndex;
    const place = s.place;
    if (isCulprit) {
      return {
        statement: L(
          `${s.en}: 'I was in the ${place.en} the whole evening. I never went near the table.'`,
          `${s.ar}: «كنت في ${place.ar} طول السهرة. ماقربتش من الترابيزة أبداً».`
        ),
        alibi: L(`They say they were in the ${place.en} from 11:25 to 11:45.`, `بيقول إنه كان في ${place.ar} من 11:25 لـ 11:45.`)
      };
    }
    return {
      statement: L(
        `${s.en}: 'I was in the ${place.en} all evening. I heard the glass break, then everyone started shouting.'`,
        `${s.ar}: «كنت في ${place.ar} طول السهرة. سمعت صوت الكوباية بتتكسر وبعدها الكل بدأ يصرخ».`
      ),
      alibi: L(`They say they were in the ${place.en} all evening.`, `بيقول إنه كان في ${place.ar} طول السهرة.`)
    };
  });

  const explanation = L(
    `${culpritName} is the culprit. They claimed to be in the ${claimPlace.en}, but wet footprints from there lead straight to the dining room, and their shoes are the only ones still soaking. A ${vial.en} hidden in their ${hiding.en} matches the stain on ${victimName}'s glass, and the tray proves someone handled that glass after it was poured. Every other suspect has a witness placing them elsewhere, so the broken watch and the torn letter were only distractions.`,
    `${culpritName} هو الجاني. قال إنه كان في ${claimPlace.ar}، لكن آثار المطر ماشية من هناك لغرفة الطعام، وجزمته هي الوحيدة اللي لسه مبلولة. ${vial.ar} مخبية في ${hiding.ar} بتاعته ونفس اللون على كاس ${victimName}، والصينية بتثبت إن حد لمس الكاس بعد ما اتصب. كل باقي المشتبه فيهم ليهم شاهد بيقول إنهم كانوا في مكان تاني، فالساعة المكسورة والجواب كانوا تشتيت بس.`
  );

  const evidence = shuffle(rng, clues);
  const intro = L(
    `During a stormy anniversary dinner, ${victimName} collapsed moments after raising his glass. The doors were locked from inside. Four guests had a reason to silence him. One of them is lying.`,
    `في عشا ذكرى جواز وسط عاصفة، وقع ${victimName} بعد لحظات من رفعه كاسه. الأبواب كانت مقفولة من جوه. أربعة ضيوف عندهم سبب يسكتوه، وواحد بس فيهم بيكدب.`
  );

  return {
    title: L("THE LAST TOAST", "الكأس الأخير"),
    location: `${victimHouse} · ${L("PRIVATE DINING ROOM", "غرفة الطعام الخاصة")}`,
    victim: victimName,
    time: clock(poisonMinute, ar),
    intro,
    suspects: suspects.map((s, i) => ({
      name: s[L("en", "ar")],
      role: L(s.role.en, s.role.ar),
      motive: s.role.motive[L("en", "ar")](victimName),
      alibi: statements[i].alibi
    })),
    statements: statements.map(x => x.statement),
    evidence,
    culpritIndex,
    solution: culpritName,
    explanation
  };
}
