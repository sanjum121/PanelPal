/**
 * Urdu script -> Roman Urdu (English letters), used so the live transcript never shows Urdu script.
 *
 * Chrome's Urdu speech model (ur-PK) is the best one for Urdu and mixed Urdu + English speech, but it
 * writes everything in Urdu letters (even English words such as "project"). This turns that text into
 * the Roman Urdu students actually type ("mera project ek smart system hai").
 *
 * How it works, per word:
 *  1. Dictionary: common Urdu words (spelled the usual way: "hai", "kya", "nahi") and English words that
 *     the Urdu model writes in Urdu letters ("پروجیکٹ" -> "project", "ڈیٹا" -> "data").
 *  2. Fallback: letter-by-letter phonetic rules with simple vowel guessing (approximate on purpose;
 *     the student can fix any word in the editable transcript, and the examiner judges content, not spelling).
 *
 * Anything that is not Urdu script (English letters, digits, punctuation) passes through untouched, so it is
 * safe to run on text that is already Roman or mixed. Pure and synchronous: no network, no AI call.
 */

/* ------------------------------------------------------------------ */
/* Normalisation                                                       */
/* ------------------------------------------------------------------ */

const MARKS = /[\u064B-\u065F\u0670\u0640\u200C\u200D\u200E\u200F]/g // harakat, tatweel, zero-width marks

/** Collapse look-alike letters so one spelling matches regardless of keyboard/engine. */
function normalise(word: string): string {
  return word
    .replace(MARKS, "")
    .replace(/\u064A|\u0649/g, "\u06CC") // ي ى -> ی
    .replace(/\u0643/g, "\u06A9") // ك -> ک
    .replace(/[\u0647\u06C1\u06D5\u06C3]/g, "\u06C1") // ه ە ۃ -> ہ
}

const ARABIC_LETTER = /[\u0621-\u063A\u0641-\u064A\u066E-\u06D3\u06FA-\u06FF]/
const ARABIC_RUN = /[\u0621-\u063A\u0641-\u064A\u066E-\u06D3\u06FA-\u06FF\u064B-\u065F\u0670\u0640\u200C\u200D]+/g

const PUNCT: Record<string, string> = { "\u06D4": ".", "\u060C": ",", "\u061F": "?", "\u061B": ";", "\u066B": ".", "\u066C": "," }
const DIGITS = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669"
const DIGITS_EXT = "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9"

/* ------------------------------------------------------------------ */
/* Dictionary                                                          */
/* ------------------------------------------------------------------ */

// "urdu spelling=roman" lines. Keys are normalised at load, so spelling variants collapse.
const WORDS = `
ہے=hai
ہیں=hain
ہوں=hoon
ہو=ho
تھا=tha
تھی=thi
تھے=the
تھیں=thin
ہوتا=hota
ہوتی=hoti
ہوتے=hote
ہوگا=hoga
ہوگی=hogi
ہوئی=hui
ہوا=hua
ہوئے=hue
ہوسکتا=ho sakta
کا=ka
کی=ki
کے=ke
کو=ko
سے=se
میں=mein
پر=par
پے=pe
نے=ne
اور=aur
یا=ya
لیکن=lekin
مگر=magar
کہ=ke
کیا=kya
کیوں=kyun
کیسے=kaise
کیسا=kaisa
کب=kab
کہاں=kahan
کون=kaun
کتنا=kitna
کتنی=kitni
کتنے=kitne
یہ=yeh
وہ=woh
اس=is
ان=un
اسے=isay
انہیں=unhein
انہوں=unhon
ہم=hum
ہمارا=hamara
ہماری=hamari
ہمارے=hamare
ہمیں=humein
میرا=mera
میری=meri
میرے=mere
مجھے=mujhe
مجھ=mujh
آپ=aap
آپکا=aap ka
آپکی=aap ki
تم=tum
تمہارا=tumhara
تمہیں=tumhein
تو=toh
نہیں=nahi
نہ=na
بھی=bhi
ہی=hi
بس=bas
صرف=sirf
بہت=bohat
زیادہ=zyada
کم=kam
سب=sab
کچھ=kuch
کوئی=koi
ہر=har
ایک=ek
دو=do
تین=teen
چار=char
پانچ=paanch
چھ=chhe
سات=saat
آٹھ=aath
نو=nau
دس=das
اب=ab
پھر=phir
جب=jab
تب=tab
جہاں=jahan
یہاں=yahan
وہاں=wahan
اگر=agar
کیونکہ=kyunke
لیے=liye
لئے=liye
ساتھ=saath
طرح=tarah
بعد=baad
پہلے=pehle
دوران=dauran
ذریعے=zariye
ذریعہ=zariya
مطلب=matlab
یعنی=yaani
ہاں=haan
جی=ji
اچھا=acha
ٹھیک=theek
صحیح=sahi
بالکل=bilkul
شروع=shuru
آخر=aakhir
اندر=andar
باہر=bahar
اوپر=upar
نیچے=neeche
درمیان=darmiyan
علاوہ=ilawa
مثال=misaal
مثلا=maslan
جیسے=jaise
جیسا=jaisa
ایسے=aise
ایسا=aisa
ایسی=aisi
اسی=isi
اسکا=iska
اسکی=iski
جو=jo
جس=jis
جن=jin
جسے=jisay
کرنا=karna
کرتا=karta
کرتی=karti
کرتے=karte
کر=kar
کرکے=karke
کرنے=karne
کریں=karein
کروں=karun
کرو=karo
کرسکتا=kar sakta
کیے=kiye
سکتا=sakta
سکتی=sakti
سکتے=sakte
چاہتا=chahta
چاہتی=chahti
چاہتے=chahte
چاہیے=chahiye
چاہئے=chahiye
بنایا=banaya
بنائی=banai
بنائے=banaye
بنانا=banana
بناتے=banate
بنتا=banta
بنتی=banti
بن=ban
استعمال=istemal
لگایا=lagaya
لگاتے=lagate
لگتا=lagta
لگتی=lagti
لگ=lag
دیکھ=dekh
دیکھا=dekha
دیکھتے=dekhte
دیکھتا=dekhta
لیا=liya
لی=li
لے=le
لینا=lena
دیا=diya
دی=di
دے=de
دینا=dena
جانا=jana
جاتا=jata
جاتی=jati
جاتے=jate
جائے=jaye
جا=ja
گیا=gaya
گئی=gayi
گئے=gaye
آیا=aaya
آئی=aayi
آئے=aaye
آتا=aata
آتی=aati
آتے=aate
آ=aa
ملتا=milta
ملتی=milti
ملا=mila
مل=mil
بتاتا=batata
بتاتی=batati
بتانا=batana
بتاؤں=bataun
سمجھ=samajh
سمجھتا=samajhta
سمجھنا=samajhna
کہتے=kehte
کہتا=kehta
کہنا=kehna
کہا=kaha
بولتا=bolta
بولنا=bolna
رہا=raha
رہی=rahi
رہے=rahe
رہتا=rehta
رہتی=rehti
رہتے=rehte
رکھا=rakha
رکھتے=rakhte
چلتا=chalta
چلتی=chalti
چلتے=chalte
چلانا=chalana
چلا=chala
دکھاتا=dikhata
دکھاتی=dikhati
دکھائی=dikhai
بھیجتا=bhejta
بھیج=bhej
پڑھ=parh
پڑھتا=parhta
نظر=nazar
کام=kaam
مسئلہ=masla
مسائل=masail
حل=hal
مقصد=maqsad
مقاصد=maqasid
ہدف=hadaf
طریقہ=tareeqa
طریقے=tareeqe
ضرورت=zaroorat
فائدہ=faida
فوائد=fawaid
نظام=nizaam
آبپاشی=aabpashi
پانی=pani
فصل=fasal
فصلیں=faslein
کسان=kisan
زمین=zameen
مٹی=mitti
موسم=mausam
طالب=talib
طلبہ=talba
طالبعلم=talibilm
استاد=ustaad
اساتذہ=asatiza
ڈاکٹر=doctor
مریض=mareez
اسپتال=hospital
ہسپتال=hospital
صحت=sehat
علاج=ilaaj
تعلیم=taleem
سکول=school
اسکول=school
یونیورسٹی=university
کالج=college
امتحان=imtihan
نمبر=number
سوال=sawal
جواب=jawab
وجہ=wajah
نتیجہ=nateeja
نتائج=nataij
تجربہ=tajurba
تجربات=tajurbat
ڈیٹا=data
ڈیٹابیس=database
ڈیٹا بیس=database
ڈیٹاسیٹ=dataset
ڈیٹا سیٹ=dataset
ماڈل=model
ماڈلز=models
ایپ=app
ایپلیکیشن=application
ایپلیکیشنز=applications
ویب=web
سائٹ=site
ویبسائٹ=website
ویب سائٹ=website
سافٹ ویئر=software
سافٹ وئیر=software
سافٹویئر=software
ہارڈ ویئر=hardware
ہارڈویئر=hardware
الگورتھم=algorithm
الگورتھمز=algorithms
مشین=machine
لرننگ=learning
ڈیپ=deep
نیورل=neural
نیٹ ورک=network
نیٹورک=network
ٹریننگ=training
ٹیسٹنگ=testing
ٹیسٹ=test
ڈویلپمنٹ=development
ڈیولپمنٹ=development
ڈیزائن=design
امپلیمنٹ=implement
امپلیمنٹیشن=implementation
ریسرچ=research
پیپر=paper
پیپرز=papers
فیچر=feature
فیچرز=features
یوزر=user
یوزرز=users
انٹرفیس=interface
ڈیش بورڈ=dashboard
ڈیشبورڈ=dashboard
لاگ ان=login
پاس ورڈ=password
سرور=server
کلائنٹ=client
فرنٹ اینڈ=front end
بیک اینڈ=back end
فریم ورک=framework
لائبریری=library
کوڈ=code
کوڈنگ=coding
پروگرام=program
پروگرامنگ=programming
پائتھون=python
پایتھون=python
پائیتھن=python
جاوا=java
ری ایکٹ=react
ٹول=tool
ٹولز=tools
پلیٹ فارم=platform
کلاؤڈ=cloud
ایکوریسی=accuracy
ایکیوریسی=accuracy
پرفارمنس=performance
رزلٹ=result
رزلٹس=results
پرابلم=problem
سلوشن=solution
چیلنج=challenge
چیلنجز=challenges
لمیٹیشن=limitation
لمیٹیشنز=limitations
فیوچر=future
ورک=work
سکوپ=scope
ٹائم=time
ٹائم لائن=timeline
بجٹ=budget
ٹیم=team
سپروائزر=supervisor
پینل=panel
ڈیفنس=defense
وائیوا=viva
ایف وائی پی=FYP
پروجیکٹ=project
پروجیکٹس=projects
پراجیکٹ=project
پراجیکٹس=projects
سسٹم=system
سسٹمز=systems
کلاس=class
ڈیٹیکشن=detection
ریکگنیشن=recognition
کلاسیفیکیشن=classification
پریڈکشن=prediction
امیج=image
امیجز=images
ویڈیو=video
آڈیو=audio
سینسر=sensor
سینسرز=sensors
ارڈوینو=arduino
آرڈینو=arduino
موبائل=mobile
اینڈرائیڈ=android
سمارٹ=smart
اسمارٹ=smart
اے آئی=AI
اے پی آئی=API
ایپیآئی=API
ایم ایل=ML
آئی او ٹی=IoT
ایس کیو ایل=SQL
ہیلو=hello
شکریہ=shukriya
سر=sir
ڈینٹل=dental
ڈینٹسٹ=dentist
ڈینٹسٹری=dentistry
کلینک=clinic
کلینکس=clinics
مینجمنٹ=management
منیجمنٹ=management
مینیجمنٹ=management
مینجر=manager
ڈیفرنشیایشن=differentiation
ڈفرنشیشن=differentiation
ڈیفرنٹیئشن=differentiation
پوزیشننگ=positioning
پوزیشنگ=positioning
پوزیشن=position
پلان=plan
پلانز=plans
پاکستان=Pakistan
لاہور=Lahore
کراچی=Karachi
اسلام آباد=Islamabad
سمال=small
بگ=big
فنانشل=financial
فنانشیل=financial
فوکس=focus
الریڈی=already
ایلریڈی=already
ملٹیپل=multiple
ایویلیبل=available
اویلیبل=available
اینڈ=and
فار=for
وِد=with
ایڈمن=admin
ایڈمن پینل=admin panel
اپائنٹمنٹ=appointment
اپائنٹمنٹس=appointments
بلنگ=billing
انوائس=invoice
انوائسز=invoices
ریکارڈ=record
ریکارڈز=records
پیشنٹ=patient
پیشنٹس=patients
رپورٹ=report
رپورٹس=reports
سبسکرپشن=subscription
پیمنٹ=payment
پیمنٹس=payments
مارکیٹ=market
مارکیٹنگ=marketing
کسٹمر=customer
کسٹمرز=customers
کمپیٹیٹر=competitor
کمپیٹیٹرز=competitors
کمپیٹیشن=competition
اسٹریٹجی=strategy
اسٹریٹیجی=strategy
بزنس=business
ماڈیول=module
ماڈیولز=modules
آٹومیشن=automation
ڈیجیٹل=digital
آن لائن=online
آف لائن=offline
ایکسل=excel
ریئل ٹائم=real time
اسکیل ایبل=scalable
سیکیورٹی=security
پرائیویسی=privacy
انٹیگریشن=integration
ڈیپلائمنٹ=deployment
ٹیکنالوجی=technology
ٹیکنالوجیز=technologies
ایجوکیشن=education
ہیلتھ=health
ہیلتھ کیئر=healthcare
مینول=manual
مینوئل=manual
طالب علم=talib ilm
فیصد=percent
کتاب=kitab
نوڈ=node
ایف وائے پی=FYP
ڈی ایل=DL
ایچ ٹی ایم ایل=HTML
سی ایس ایس=CSS
ایم ایل ماڈل=ML model
ایکسپریمنٹ=experiment
ایکسپریمنٹس=experiments
ڈیپ لرننگ=deep learning
ٹرین=train
ٹرینڈ=trained
ٹیسٹڈ=tested
ایکسیلنٹ=excellent
فنکشن=function
فنکشنز=functions
ٹائپ=type
کنٹرول=control
کنکشن=connection
انٹرنیٹ=internet
وائی فائی=wifi
بلوٹوتھ=bluetooth
بیٹری=battery
اسکرین=screen
بٹن=button
کیمرہ=camera
مائیک=mic
میم=madam
`

const DICT = new Map<string, string>()
for (const line of WORDS.split("\n")) {
  const i = line.indexOf("=")
  if (i > 0) DICT.set(normalise(line.slice(0, i).trim()), line.slice(i + 1).trim())
}

/** "میں" is "mein" (in) most of the time, but "main" (I) right before these words. */
const MAIN_BEFORE = new Set(
  [
    "ہوں", "نے", "کروں", "کرتا", "کرتی", "سکتا", "سکتی", "چاہتا", "چاہتی", "جانتا", "جانتی", "سمجھتا", "سمجھتی", "بنایا", "بنائی",
    "دیکھا", "دیکھتا", "لگا", "بتاتا", "بتاتی", "بتاؤں", "کہوں", "کہتا", "کہتی", "نے", "رہا", "رہی", "پڑھتا", "پڑھتی",
  ].map(normalise)
)

/* ------------------------------------------------------------------ */
/* Phonetic fallback                                                   */
/* ------------------------------------------------------------------ */

const CONS: Record<string, string> = {
  "\u0628": "b", "\u067E": "p", "\u062A": "t", "\u0679": "t", "\u062B": "s", "\u062C": "j", "\u0686": "ch",
  "\u062D": "h", "\u062E": "kh", "\u062F": "d", "\u0688": "d", "\u0630": "z", "\u0631": "r", "\u0691": "r",
  "\u0632": "z", "\u0698": "zh", "\u0633": "s", "\u0634": "sh", "\u0635": "s", "\u0636": "z", "\u0637": "t",
  "\u0638": "z", "\u063A": "gh", "\u0641": "f", "\u0642": "q", "\u06A9": "k", "\u06AF": "g", "\u0644": "l",
  "\u0645": "m", "\u0646": "n", "\u06BA": "n",
}
// consonant + do-chashmi he (ھ) = aspirated sound
const ASPIRATED: Record<string, string> = {
  "\u0628": "bh", "\u067E": "ph", "\u062A": "th", "\u0679": "th", "\u062C": "jh", "\u0686": "chh",
  "\u062F": "dh", "\u0688": "dh", "\u06A9": "kh", "\u06AF": "gh", "\u0631": "rh", "\u0691": "rh", "\u0644": "lh", "\u0645": "mh", "\u0646": "nh",
}

type Seg = { t: string; v: boolean } // text, isVowel

function phonetic(word: string): string {
  const chars = [...word]
  const segs: Seg[] = []
  const n = chars.length
  const isLetter = (c: string | undefined) => !!c && ARABIC_LETTER.test(c)

  for (let i = 0; i < n; i++) {
    const c = chars[i]
    const next = chars[i + 1]
    const prevIsVowelish = segs.length > 0 && segs[segs.length - 1].v
    const atStart = i === 0
    const atEnd = i === n - 1

    if (c === "\u06BE") {
      // stray do-chashmi he with nothing to attach to
      segs.push({ t: "h", v: false })
    } else if (CONS[c]) {
      if (next === "\u06BE" && ASPIRATED[c]) {
        segs.push({ t: ASPIRATED[c], v: false })
        i++
      } else if (c === "\u06BA" && (atEnd || !isLetter(next))) {
        segs.push({ t: "n", v: false })
      } else {
        segs.push({ t: CONS[c], v: false })
      }
    } else if (c === "\u0627") {
      // alef
      segs.push({ t: "a", v: true })
    } else if (c === "\u0622") {
      segs.push({ t: "aa", v: true })
    } else if (c === "\u0639") {
      // ain: a vowel-like sound
      segs.push({ t: "a", v: true })
    } else if (c === "\u0648") {
      // waw
      if (atStart && isLetter(next) && !["\u0627", "\u06CC", "\u06D2"].includes(next)) segs.push({ t: "w", v: false })
      else if (prevIsVowelish) segs.push({ t: "w", v: false })
      else segs.push({ t: "o", v: true })
    } else if (c === "\u06CC") {
      // yeh
      if (atStart) segs.push({ t: "y", v: false })
      else if (prevIsVowelish && !atEnd) segs.push({ t: "y", v: false })
      else if (atEnd) segs.push({ t: "i", v: true })
      else segs.push({ t: "i", v: true })
    } else if (c === "\u06D2") {
      segs.push({ t: "e", v: true })
    } else if (c === "\u0626") {
      segs.push({ t: prevIsVowelish ? "y" : "i", v: !prevIsVowelish })
    } else if (c === "\u0624") {
      segs.push({ t: "o", v: true })
    } else if (c === "\u06C1") {
      // heh: "a" at the end of a word after a consonant ("kamra"), otherwise "h"
      if (atEnd && segs.length > 0 && !segs[segs.length - 1].v) segs.push({ t: "a", v: true })
      else segs.push({ t: "h", v: false })
    } else if (c === "\u0621") {
      /* hamza on its own: skip */
    } else {
      segs.push({ t: "", v: false })
    }
  }

  // Short vowels are never written in Urdu, so guess one: between two consonants add "a" when the
  // second is followed by a vowel (k-t-a-b -> katab); leave final clusters alone (dost, waqt).
  let out = ""
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]
    out += s.t
    const nxt = segs[i + 1]
    const after = segs[i + 2]
    if (!s.v && s.t && nxt && !nxt.v && nxt.t && after && after.v) out += "a"
  }
  // Tidy runs of vowels from alef + waw/yeh combinations.
  return out.replace(/aaa+/g, "aa").replace(/oo+/g, "o").replace(/ii+/g, "i")
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export function hasUrduScript(text: string): boolean {
  return ARABIC_LETTER.test(text)
}

function mapChar(c: string): string {
  const d = DIGITS.indexOf(c)
  if (d >= 0) return String(d)
  const e = DIGITS_EXT.indexOf(c)
  if (e >= 0) return String(e)
  return PUNCT[c] ?? c
}

/**
 * Convert any Urdu-script words in `text` to Roman Urdu. Non-Urdu text is returned unchanged
 * (apart from Urdu punctuation and digits, which become their normal versions).
 */
export function urduToRoman(text: string): string {
  if (!text) return text
  const runs: { word: boolean; s: string }[] = []
  let last = 0
  for (const m of text.matchAll(ARABIC_RUN)) {
    const idx = m.index ?? 0
    if (idx > last) runs.push({ word: false, s: text.slice(last, idx) })
    runs.push({ word: true, s: normalise(m[0]) })
    last = idx + m[0].length
  }
  if (last < text.length) runs.push({ word: false, s: text.slice(last) })

  const wordIdx = runs.map((r, i) => (r.word ? i : -1)).filter((i) => i >= 0)
  const out: string[] = runs.map((r) => (r.word ? "" : [...r.s].map(mapChar).join("")))
  for (let k = 0; k < wordIdx.length; k++) {
    const i = wordIdx[k]
    const word = runs[i].s
    const nextI = wordIdx[k + 1]
    // Phrases written with spaces ("ڈیٹا بیس" = database, "ایف وائی پی" = FYP): try 3 words, then 2.
    let matched = false
    for (const span of [3, 2]) {
      const idxs = wordIdx.slice(k, k + span)
      if (idxs.length < span) continue
      const contiguous = idxs.every((x, j) => j === 0 || (x === idxs[j - 1] + 2 && runs[x - 1].s === " "))
      if (!contiguous) continue
      const hit = DICT.get(idxs.map((x) => runs[x].s).join(" "))
      if (hit === undefined) continue
      out[idxs[0]] = hit
      for (let j = 1; j < span; j++) {
        out[idxs[j] - 1] = ""
        out[idxs[j]] = ""
      }
      k += span - 1
      matched = true
      break
    }
    if (matched) continue
    const nextWord = nextI !== undefined ? runs[nextI].s : ""
    const startsSentence = i === 0 || /[.!?\n\u06D4\u061F]\s*$/.test(runs[i - 1].s)
    out[i] = word === normalise("میں") && (startsSentence || MAIN_BEFORE.has(nextWord)) ? "main" : (DICT.get(word) ?? phonetic(word))
  }
  return out.join("").replace(/[ \t]{2,}/g, " ")
}


/**
 * Clean an AI reply that is meant to be Roman Urdu: strip quotes/fences, and if it is empty, absurdly long, or still
 * contains Urdu script, fall back to the rule-based conversion of the original text.
 */
export function tidyRomanReply(reply: string, original: string): string {
  let t = reply.trim()
  const fence = t.match(/^```[a-z]*\s*([\s\S]*?)```$/i)
  if (fence) t = fence[1].trim()
  t = t.replace(/^["'\u201C\u2018]+|["'\u201D\u2019]+$/g, "").trim()
  if (hasUrduScript(t)) t = urduToRoman(t)
  const maxLen = Math.max(200, original.length * 3)
  if (!t || t.length > maxLen) return urduToRoman(original)
  return t
}
