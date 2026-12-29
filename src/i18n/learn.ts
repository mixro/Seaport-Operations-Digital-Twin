import { add } from './index';
import glossary from './en/glossary.json';
import hunts from './en/hunts.json';
import learn from './en/learn.json';
import know from './en/know.json';
import lessons from './en/lessons.json';
import practice from './en/practice.json';
import quiz from './en/quiz.json';

/** The long texts of the Learning Center. They are loaded only when somebody learns. */
add(learn, lessons, quiz, know, hunts, practice, glossary);
export const GLOSSARY: Record<string, { t: string; m: string; k: string; l: string; d: string }> = glossary.glos;
export const COUNTS = Object.fromEntries(Object.entries(quiz.quiz).map(([k, v]) => [k, v.length]));
export { t, has, assetName } from './index';
