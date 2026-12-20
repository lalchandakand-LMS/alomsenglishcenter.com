import { ENV } from '../config/env.js';
import { getDb, type DatabaseAdapter } from '../db/adapter.js';

export interface StudyCoachReply {
  answer: string;
  mode: 'self-hosted' | 'external-adapter';
  recommendedCourseIds: string[];
}

interface CurriculumTip {
  keywords: string[];
  bn: string;
  en: string;
  category: string;
}

const CURRICULUM_KNOWLEDGE_BASE: CurriculumTip[] = [
  {
    keywords: ['ielts', 'band', 'writing', 'task 2', 'speaking', 'reading', 'listening'],
    category: 'IELTS',
    bn: `IELTS-এ ৭.৫+ থেকে ৮.০ ব্যান্ড পাওয়ার জন্য ৪টি কার্যকর নিয়ম অনুসরণ করুন:
1) Writing Task 2: প্রতি প্যারাগ্রাফে একটি সুস্পষ্ট Topic Sentence + বাস্তব উদাহরণ দিন। জটিল কিন্তু স্বাভাবিক লিংকিং ওয়ার্ড (Consequently, In contrast, Notwithstanding) ব্যবহার করুন।
2) Speaking Part 2 & 3: মুখস্থ উত্তর এড়িয়ে PREP পদ্ধতি (Point -> Reason -> Example -> Point) ব্যবহার করুন।
3) Reading: স্কিমিং (মূল ভাব) এবং স্ক্যানিং (তারিখ, নাম, সংখ্যা) আলাদা অনুশীলন করুন।`,
    en: `To target IELTS Band 7.5–8.0, structure your weekly practice around these 4 pillars:
1) Writing Task 2: Anchor every body paragraph with a crisp topic sentence, extend your argument logically, and support it with one concrete example.
2) Speaking Part 2 & 3: Use the PREP framework (Point -> Reason -> Example -> Point) instead of memorized scripts.
3) Reading: Separate skimming (2 min overview) from scanning (exact keywords/synonyms).`,
  },
  {
    keywords: ['spoken', 'fluency', 'pronunciation', 'speaking', 'talk', 'interview'],
    category: 'Spoken English',
    bn: `Spoken English-এ জড়তা কাটাতে প্রতিদিন ১৫ মিনিট Shadowing ও Frame Practice করুন:
1) বাংলা থেকে শব্দ-বাই-শব্দ অনুবাদ বন্ধ করে Ready Sentence Frames ব্যবহার করুন (যেমন: "From my perspective...", "What I find most effective is...").
2) প্রতিদিন নিজের ভয়েসে ২ মিনিট অডিও রেকর্ড করে উচ্চারণ ও Pause যাচাই করুন।`,
    en: `Build Spoken English fluency in 15 minutes daily using Sentence Frames + Audio Shadowing:
1) Stop word-for-word Bangla translation—practice high-frequency frames ("From my perspective...", "The key reason is...").
2) Record a 2-minute daily voice memo on a familiar topic and check clarity, stress, and pacing.`,
  },
  {
    keywords: ['grammar', 'tense', 'modifier', 'connector', 'hsc', 'ssc', 'narration', 'preposition'],
    category: 'Grammar & Writing',
    bn: `HSC/SSC ও একাডেমিক গ্রামারে পুরো নম্বর পেতে এই কৌশলগুলো কাজে লাগান:
1) Modifiers: প্রি-মডিফায়ার (Adjective/Participle/Noun-adjective) ও পোস্ট-মডিফায়ার (Prepositional phrase/Infinitive/Appositive) বাক্যের অর্থ দেখে বসান।
2) Connectors: বাক্যের কারণ (since/because), ফলাফল (therefore/consequently) নাকি বৈপরীত্য (however/although) বোঝাচ্ছে তা চিহ্নিত করুন।
3) Tense Consistency: প্যাসেজের প্রথম বাক্যের কাল (Past না Present) অনুসরণ করে পুরো উত্তর লিখুন।`,
    en: `Master Academic Grammar (Modifiers, Connectors, Narration & Tense Consistency):
1) Check whether the blank describes a noun (adjective/participle modifier) or action (adverb/infinitive).
2) Identify logical flow before choosing a connector: cause (because/since), contrast (however/although), or result (consequently/therefore).
3) Lock onto the tense of the opening sentence and keep verb forms consistent throughout.`,
  },
  {
    keywords: ['kid', 'phonics', 'child', 'class 1', 'class 5', 'junior', 'vocabulary'],
    category: 'Kids English',
    bn: `ছোট শিক্ষার্থীদের (KG – Class 5) ইংরেজি শেখানোর সেরা কৌশল হলো Phonics + Visual Storytelling:
প্রতিদিন ৫টি ছবিসহ শব্দ, ৪২টি ফনিক্স সাউন্ড ব্লেন্ডিং এবং ২ লাইনের ছোট গল্প উচ্চস্বরে পড়ার অনুশীলন করান।`,
    en: `For young learners (KG–Grade 5), combine 42-sound Jolly Phonics blending with 5 visual vocabulary words and 2-minute read-aloud storybooks daily.`,
  },
];

function detectBangla(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

export async function generateStudyCoachResponse(
  prompt: string,
  langHint: 'bn' | 'en' = 'en',
  db: DatabaseAdapter = getDb()
): Promise<StudyCoachReply> {
  const cleanPrompt = prompt.trim();
  const isBn = detectBangla(cleanPrompt) || langHint === 'bn';

  // Fetch active catalog courses from DB to give grounded, live batch recommendations
  const courses = await db.all<Record<string, unknown>>(
    'SELECT id, title, title_bn, category, price_bdt, instructor_name FROM courses WHERE published = 1 AND trashed = 0 ORDER BY enrolled_count DESC LIMIT 8'
  );

  // Optional external OpenAI-compatible adapter only if explicitly configured by admin
  if (ENV.studyCoachExternalUrl && ENV.studyCoachApiKey) {
    try {
      const resp = await fetch(ENV.studyCoachExternalUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ENV.studyCoachApiKey}`,
        },
        body: JSON.stringify({
          model: ENV.studyCoachModel || 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content:
                "You are the Academic Study Mentor for Alom's English Center. Give concise, accurate guidance in Bangla or English matching the student's language.",
            },
            { role: 'user', content: cleanPrompt },
          ],
          temperature: 0.3,
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content?.trim();
        if (content) {
          return {
            answer: content,
            mode: 'external-adapter',
            recommendedCourseIds: courses.slice(0, 2).map((c) => String(c.id)),
          };
        }
      }
    } catch {
      // Fall back safely to standalone self-hosted curriculum engine
    }
  }

  const lower = cleanPrompt.toLowerCase();

  // Check simple grammar correction requests ("correct:", "check:", "sentence")
  if (
    lower.includes('correct') ||
    lower.includes('check grammar') ||
    lower.includes('ভুল') ||
    lower.includes('sentence')
  ) {
    const sampleFixes = [
      { bad: /\bi am agree\b/gi, fix: '"I agree" (agree is a verb, so omit "am")' },
      { bad: /\bdiscuss about\b/gi, fix: '"discuss [topic]" (no preposition "about" after discuss)' },
      { bad: /\bmore better\b/gi, fix: '"much better" (avoid double comparatives)' },
      { bad: /\bdidn't went\b/gi, fix: '"didn\'t go" (use base verb V1 after did/didn\'t)' },
      { bad: /\bhe go\b/gi, fix: '"he goes" (third-person singular takes -s/-es in simple present)' },
    ];
    const matchedFixes = sampleFixes
      .filter((r) => r.bad.test(cleanPrompt))
      .map((r) => `• ${r.fix}`);

    if (matchedFixes.length > 0) {
      return {
        answer: isBn
          ? `আপনার বাক্য যাচাই করে নিচের সংশোধনগুলো পাওয়া গেছে:\n${matchedFixes.join('\n')}\n\nআরও বাক্য পরীক্ষা করতে পাঠাতে পারেন বা Grammar & Writing ব্যাচের ফ্রি প্রিভিউ লেসন দেখুন।`
          : `Grammar Check Feedback:\n${matchedFixes.join('\n')}\n\nSend another sentence anytime or practice inside our Grammar & Writing diagnostic quiz.`,
        mode: 'self-hosted',
        recommendedCourseIds: courses
          .filter((c) => String(c.category).includes('Grammar'))
          .map((c) => String(c.id)),
      };
    }
  }

  const matchedTip = CURRICULUM_KNOWLEDGE_BASE.find((tip) =>
    tip.keywords.some((kw) => lower.includes(kw))
  );

  const recommended = matchedTip
    ? courses.filter((c) => String(c.category) === matchedTip.category)
    : courses.slice(0, 2);

  const courseLines = (recommended.length > 0 ? recommended : courses.slice(0, 2))
    .slice(0, 2)
    .map((c) => {
      const title = isBn && c.title_bn ? String(c.title_bn) : String(c.title);
      return `• ${title} — ৳${c.price_bdt} (${c.instructor_name})`;
    })
    .join('\n');

  if (matchedTip) {
    return {
      answer: `${isBn ? matchedTip.bn : matchedTip.en}\n\n${
        isBn ? 'আপনার জন্য প্রাসঙ্গিক ব্যাচ:' : 'Recommended Active Batches:'
      }\n${courseLines}`,
      mode: 'self-hosted',
      recommendedCourseIds: recommended.map((c) => String(c.id)),
    };
  }

  return {
    answer: isBn
      ? `আলম'স ইংলিশ সেন্টারের স্টাডি পার্টনারে স্বাগতম! আপনি আমাকে নিচের যেকোনো বিষয়ে প্রশ্ন করতে পারেন:\n• IELTS Band 8.0 Writing Task 2 বা Speaking টিপস\n• Spoken English জড়তা কাটানোর কৌশল ও Sentence Frame\n• HSC/SSC গ্রামার (Modifiers, Connectors, Tense)\n• যেকোনো ইংরেজি বাক্যের গ্রামার যাচাই\n\nজনপ্রিয় ব্যাচসমূহ:\n${courseLines}`
      : `Welcome to Alom's English Center Study Coach! Ask me about:\n• IELTS Writing Task 2 structure & Band 8.0 Speaking tips\n• Spoken English fluency drills & interview framing\n• HSC/SSC Grammar (Modifiers, Connectors, Narration)\n• Quick sentence grammar checks (e.g. "Check grammar: I am agree")\n\nPopular Batches:\n${courseLines}`,
    mode: 'self-hosted',
    recommendedCourseIds: courses.slice(0, 2).map((c) => String(c.id)),
  };
}
