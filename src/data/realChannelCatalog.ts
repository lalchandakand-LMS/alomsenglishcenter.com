export interface RealChannelLessonSeed {
  id: string;
  title: string;
  moduleTitle: string;
  orderIndex: number;
  durationMinutes: number;
  durationLabel: string;
  videoId: string;
}

export interface RealChannelCourseSeed {
  courseId: string;
  title: string;
  titleBn: string;
  subtitle: string;
  subtitleBn: string;
  category: string;
  level: string;
  instructorName: string;
  durationLabel: string;
  published: boolean;
  lessons: RealChannelLessonSeed[];
}

export const REAL_CHANNEL_COURSE_CATALOG: RealChannelCourseSeed[] = [
  {
    courseId: 'ielts-band-8-mastery',
    title: 'IELTS Vocabulary & Idioms Practice',
    titleBn: 'IELTS ভোকাবুলারি ও ইডিয়মস প্র্যাকটিস',
    subtitle: 'A focused vocabulary and idioms practice series from Alom’s English Center. This is a supplementary practice course, not a complete IELTS preparation programme.',
    subtitleBn: 'Alom’s English Center-এর নির্বাচিত ইডিয়মস ও ভোকাবুলারি ক্লাস। এটি IELTS-এর সহায়ক প্র্যাকটিস কোর্স, পূর্ণাঙ্গ IELTS প্রস্তুতি কোর্স নয়।',
    category: 'IELTS',
    level: 'Intermediate',
    instructorName: 'Alom Sir',
    durationLabel: '31m',
    published: true,
    lessons: [
      { id: 'real-ielts-idioms-01', title: 'Must-Know Idioms · Part 01', moduleTitle: 'Module 1: High-Frequency Idioms', orderIndex: 1, durationMinutes: 9, durationLabel: '8:56', videoId: 'ldZmHBX9emk' },
      { id: 'real-ielts-idioms-02', title: 'Must-Know Idioms · Part 02', moduleTitle: 'Module 1: High-Frequency Idioms', orderIndex: 2, durationMinutes: 6, durationLabel: '5:39', videoId: 'xmsQ66HWid0' },
      { id: 'real-ielts-idioms-03', title: 'Must-Know Idioms · Part 03', moduleTitle: 'Module 1: High-Frequency Idioms', orderIndex: 3, durationMinutes: 9, durationLabel: '8:34', videoId: 'g7CtkZydQuI' },
      { id: 'real-ielts-idioms-08', title: 'Must-Know Idioms · Part 08', moduleTitle: 'Module 2: Idioms in Context', orderIndex: 4, durationMinutes: 8, durationLabel: '8:03', videoId: 'j-Yzwk3aXss' },
    ],
  },
  {
    courseId: 'spoken-english-fluency-pro',
    title: 'Spoken English: Think in English & Daily Conversation',
    titleBn: 'স্পোকেন ইংলিশ: ইংরেজিতে চিন্তা ও দৈনন্দিন কথোপকথন',
    subtitle: 'Practical lessons on thinking directly in English, reducing translation habits, and using natural everyday expressions.',
    subtitleBn: 'ইংরেজিতে সরাসরি চিন্তা করা, অনুবাদের অভ্যাস কমানো এবং দৈনন্দিন কথোপকথনের স্বাভাবিক expression শেখার ক্লাস।',
    category: 'Spoken English',
    level: 'Beginner',
    instructorName: 'Alom Sir',
    durationLabel: '15m',
    published: true,
    lessons: [
      { id: 'real-spoken-think-01', title: 'Why Can’t We Speak English After Studying for Years?', moduleTitle: 'Module 1: Build Speaking Confidence', orderIndex: 1, durationMinutes: 5, durationLabel: '4:40', videoId: 'f-84o89dCSc' },
      { id: 'real-spoken-think-02', title: 'Stop Translating from Bangla · Think in English', moduleTitle: 'Module 1: Build Speaking Confidence', orderIndex: 2, durationMinutes: 8, durationLabel: '7:22', videoId: 'Z4CyAareFWY' },
      { id: 'real-spoken-daily-01', title: 'Natural Daily English: “Can/May I Have…?”', moduleTitle: 'Module 2: Everyday Conversation', orderIndex: 3, durationMinutes: 3, durationLabel: '3:00', videoId: 'p7K6Q4sTjv4' },
    ],
  },
  {
    courseId: 'english-grammar-academic-writing',
    title: 'English Grammar Mastery: SSC, HSC & Admission',
    titleBn: 'ইংলিশ গ্রামার মাস্টারি: SSC, HSC ও এডমিশন',
    subtitle: 'Real grammar lessons covering clauses, transformation, verb forms, tag questions, suffixes and prefixes, phrases, and narration.',
    subtitleBn: 'Clause, Transformation, Right Form of Verbs, Tag Question, Suffix-Prefix, Phrase ও Narration-এর বাস্তব ক্লাস।',
    category: 'Grammar & Writing',
    level: 'Intermediate',
    instructorName: 'Alom Sir',
    durationLabel: '5h 28m',
    published: true,
    lessons: [
      { id: 'real-grammar-clause', title: 'Clause Identification · Super Tips & Tricks', moduleTitle: 'Module 1: Sentence & Clause', orderIndex: 1, durationMinutes: 48, durationLabel: '47:48', videoId: 'IO0kT4MSpBY' },
      { id: 'real-grammar-degree', title: 'Transformation of Degree · 4 Rules', moduleTitle: 'Module 2: Sentence Transformation', orderIndex: 2, durationMinutes: 27, durationLabel: '26:56', videoId: 'DNWXmtV5Qww' },
      { id: 'real-grammar-transform-10', title: '10 Rules for Easy Sentence Transformation', moduleTitle: 'Module 2: Sentence Transformation', orderIndex: 3, durationMinutes: 31, durationLabel: '30:18', videoId: 'w35FsVty15w' },
      { id: 'real-grammar-right-form', title: 'Right Form of Verb · 10 Golden Rules', moduleTitle: 'Module 3: Verb & Agreement', orderIndex: 4, durationMinutes: 38, durationLabel: '37:27', videoId: 'kAvx24J-Ve8' },
      { id: 'real-grammar-tag', title: 'Tag Questions Made Easy', moduleTitle: 'Module 3: Verb & Agreement', orderIndex: 5, durationMinutes: 52, durationLabel: '51:54', videoId: 'nhAMEnFSbcE' },
      { id: 'real-grammar-affixes', title: 'Suffix & Prefix · Complete Class', moduleTitle: 'Module 4: Word Formation', orderIndex: 6, durationMinutes: 36, durationLabel: '35:54', videoId: '3F8Bcw3teRQ' },
      { id: 'real-grammar-phrase', title: 'Identification of Phrase · One Shot Class', moduleTitle: 'Module 1: Sentence & Clause', orderIndex: 7, durationMinutes: 76, durationLabel: '1:15:21', videoId: '-7paCDV2uI8' },
      { id: 'real-grammar-narration', title: 'Narration · Basic Discussion', moduleTitle: 'Module 5: Narration', orderIndex: 8, durationMinutes: 23, durationLabel: '22:15', videoId: '7dGsq1JUZns' },
    ],
  },
  {
    courseId: 'kids-phonics-reading-club',
    title: 'Kids Spoken English & Pronunciation Practice',
    titleBn: 'কিডস স্পোকেন ইংলিশ ও উচ্চারণ প্র্যাকটিস',
    subtitle: 'Short, guided practice for young learners: simple question-and-answer speaking, present continuous, and clear consonant sounds.',
    subtitleBn: 'শিশুদের জন্য সহজ প্রশ্ন-উত্তর, Present Continuous এবং consonant sound-এর ছোট ছোট অনুশীলন।',
    category: 'Kids English',
    level: 'Beginner',
    instructorName: 'Alom Sir',
    durationLabel: '6m',
    published: true,
    lessons: [
      { id: 'real-kids-questions', title: 'Kids Spoken English · Question Practice', moduleTitle: 'Module 1: Everyday Speaking', orderIndex: 1, durationMinutes: 2, durationLabel: '1:24', videoId: 'i0hCOlyfXok' },
      { id: 'real-kids-present-continuous', title: 'Kids Spoken English · Present Continuous Practice', moduleTitle: 'Module 1: Everyday Speaking', orderIndex: 2, durationMinutes: 2, durationLabel: '1:21', videoId: 'vWgpx_pvURE' },
      { id: 'real-kids-t-sound', title: 'Pronunciation Practice · /t/ Sound', moduleTitle: 'Module 2: Clear Sounds', orderIndex: 3, durationMinutes: 4, durationLabel: '3:14', videoId: 'r8pORifbDBo' },
    ],
  },
  {
    courseId: 'hsc-ssc-english-a-plus',
    title: 'SSC & HSC English Board Preparation',
    titleBn: 'SSC ও HSC ইংলিশ বোর্ড প্রস্তুতি',
    subtitle: 'Selected real lessons from Alom’s English Center for HSC and SSC learners: textbook passages, grammar, transformation, and exam-focused revision.',
    subtitleBn: 'HSC ও SSC শিক্ষার্থীদের জন্য Textbook passage, grammar, transformation ও পরীক্ষাভিত্তিক নির্বাচিত বাস্তব ক্লাস।',
    category: 'Academic (SSC/HSC)',
    level: 'Intermediate',
    instructorName: 'Alom Sir',
    durationLabel: '7h 42m',
    published: true,
    lessons: [
      { id: 'real-hsc-legend-gazi', title: 'The Legend of Gazi · HSC English 1st Paper, Unit 01 Lesson 03', moduleTitle: 'Module 1: HSC English 1st Paper', orderIndex: 1, durationMinutes: 28, durationLabel: '28:04', videoId: 'KXpq-Ca6dDc' },
      { id: 'real-hsc-myths-bengal', title: 'Myths of Bengal · HSC/Alim 2028, Unit 01 Lesson 01', moduleTitle: 'Module 1: HSC English 1st Paper', orderIndex: 2, durationMinutes: 43, durationLabel: '42:58', videoId: 'NVjxf60KmSI' },
      { id: 'real-hsc-right-forms', title: 'Right Forms of Verbs · SSC 2027–2028 Open Challenge', moduleTitle: 'Module 2: SSC Grammar', orderIndex: 3, durationMinutes: 56, durationLabel: '55:29', videoId: 'lHNqgml3QAM' },
      { id: 'real-hsc-degree', title: 'Transformation of Degree · 4 Rules', moduleTitle: 'Module 2: SSC Grammar', orderIndex: 4, durationMinutes: 27, durationLabel: '26:56', videoId: 'DNWXmtV5Qww' },
      { id: 'real-hsc-transform-10', title: '10 Rules for Sentence Transformation', moduleTitle: 'Module 2: SSC Grammar', orderIndex: 5, durationMinutes: 31, durationLabel: '30:18', videoId: 'w35FsVty15w' },
      { id: 'real-hsc-right-form-golden', title: 'Right Form of Verb · 10 Golden Rules', moduleTitle: 'Module 2: SSC Grammar', orderIndex: 6, durationMinutes: 38, durationLabel: '37:27', videoId: 'kAvx24J-Ve8' },
      { id: 'real-hsc-tag-question', title: 'Tag Questions · SSC/HSC Grammar', moduleTitle: 'Module 2: SSC Grammar', orderIndex: 7, durationMinutes: 52, durationLabel: '51:54', videoId: 'nhAMEnFSbcE' },
      { id: 'real-hsc-man-nature', title: 'Man & Nature · SSC English 1st Paper, Unit 02 Lesson 03', moduleTitle: 'Module 3: SSC English 1st Paper', orderIndex: 8, durationMinutes: 41, durationLabel: '40:07', videoId: '4Kl_Kp18owk' },
      { id: 'real-hsc-suffix-prefix', title: 'Suffix & Prefix · SSC 2027–2028', moduleTitle: 'Module 2: SSC Grammar', orderIndex: 9, durationMinutes: 36, durationLabel: '35:54', videoId: '3F8Bcw3teRQ' },
      { id: 'real-hsc-mother-language', title: 'International Mother Language Day · English 1st Paper', moduleTitle: 'Module 4: Board Textbook Lessons', orderIndex: 10, durationMinutes: 38, durationLabel: '37:32', videoId: 'Cw3u0maxzM8' },
      { id: 'real-hsc-completing-sentence', title: 'Completing Sentence · HSC 2027 English', moduleTitle: 'Module 2: SSC Grammar', orderIndex: 11, durationMinutes: 19, durationLabel: '18:31', videoId: '6hsuHj_6NYk' },
      { id: 'real-hsc-final-suggestion', title: 'SSC 2027 English 1st Paper · Final Suggestion', moduleTitle: 'Module 5: Exam Revision', orderIndex: 12, durationMinutes: 12, durationLabel: '11:10', videoId: '708i33soaXM' },
      { id: 'real-hsc-greed-rivers', title: 'The Greed of the Mighty Rivers · SSC 2027 English 1st Paper', moduleTitle: 'Module 3: SSC English 1st Paper', orderIndex: 13, durationMinutes: 46, durationLabel: '45:46', videoId: '2xoWQaqgGV0' },
    ],
  },
  {
    courseId: 'bcs-bank-job-english-prep',
    title: 'Competitive English: Grammar & Vocabulary for Admission and Jobs',
    titleBn: 'এডমিশন ও চাকরির প্রস্তুতি: কম্পিটিটিভ ইংলিশ গ্রামার ও ভোকাবুলারি',
    subtitle: 'A free starter course built from public Alom’s English Center lessons on one-word substitution, noun mastery, subject–verb agreement, gerunds, and adjective identification.',
    subtitleBn: 'Alom’s English Center-এর প্রকাশিত One Word Substitution, Noun, Subject–Verb Agreement, Gerund ও Adjective-এর বাস্তব ভিডিও ক্লাস দিয়ে সাজানো ফ্রি স্টার্টার কোর্স।',
    category: 'Job Preparation',
    level: 'All Levels',
    instructorName: 'Alom Sir',
    durationLabel: '1h 58m',
    published: true,
    lessons: [
      { id: 'real-job-one-word', title: '100 One Word Substitution for Competitive Exams', moduleTitle: 'Module 1: Vocabulary', orderIndex: 1, durationMinutes: 31, durationLabel: '30:33', videoId: '-vEwUHvDXEQ' },
      { id: 'real-job-noun-masterclass', title: 'Noun Masterclass: Basic to Advanced', moduleTitle: 'Module 2: Parts of Speech', orderIndex: 2, durationMinutes: 51, durationLabel: '50:35', videoId: 'mp2hOpfyzDE' },
      { id: 'real-job-subject-verb', title: 'Subject–Verb Agreement', moduleTitle: 'Module 3: Sentence Accuracy', orderIndex: 3, durationMinutes: 8, durationLabel: '8:06', videoId: 'XYAL2Pp109U' },
      { id: 'real-job-gerund-participle', title: 'Gerund vs Present Participle', moduleTitle: 'Module 4: Verb Forms', orderIndex: 4, durationMinutes: 21, durationLabel: '20:30', videoId: '5bHyglWiNk0' },
      { id: 'real-job-adjective', title: 'Adjective Identification: Easy Techniques', moduleTitle: 'Module 2: Parts of Speech', orderIndex: 5, durationMinutes: 7, durationLabel: '7:15', videoId: '57PpJwAbdQk' },
    ],
  },
  {
    courseId: 'varsity-admission-english-ka-kha',
    title: 'University Admission English: DU MCQ & Vocabulary',
    titleBn: 'বিশ্ববিদ্যালয় ভর্তি ইংলিশ: DU MCQ ও ভোকাবুলারি',
    subtitle: 'Real admission-focused English practice with Dhaka University question solutions, relative pronouns, and high-frequency idioms.',
    subtitleBn: 'ঢাকা বিশ্ববিদ্যালয়ের English MCQ সমাধান, Relative Pronoun ও গুরুত্বপূর্ণ idioms-এর বাস্তব ক্লাস।',
    category: 'Admission',
    level: 'Advanced',
    instructorName: 'Alom Sir',
    durationLabel: '58m',
    published: true,
    lessons: [
      { id: 'real-admission-du-mcq', title: 'DU Admission English MCQ · Previous Questions Explained', moduleTitle: 'Module 1: University Admission Practice', orderIndex: 1, durationMinutes: 31, durationLabel: '30:52', videoId: 'VLtmmQRQr-I' },
      { id: 'real-admission-relative-pronoun', title: 'Relative Pronouns · Who, Whom, Whoever & Whose', moduleTitle: 'Module 2: Admission Grammar', orderIndex: 2, durationMinutes: 19, durationLabel: '18:33', videoId: 'C1dnGK1Ft08' },
      { id: 'real-admission-idioms', title: 'Must-Know Idioms · Admission & Competitive English', moduleTitle: 'Module 3: Vocabulary', orderIndex: 3, durationMinutes: 9, durationLabel: '8:56', videoId: 'ldZmHBX9emk' },
    ],
  },
];
