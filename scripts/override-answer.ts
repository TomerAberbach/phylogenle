// Marks a Clade that data/verdict-overrides.json accepts as an Answer or not,
// when that differs from its review: `<ott> yes`, `<ott> no`, or `<ott> review`
// to keep the review's mark. Saves to data/override-answers.json.enc
import {
  readOverrideAnswers,
  writeOverrideAnswers,
} from '../pipeline/files/data-files.ts'

const [ottText, mark] = process.argv.slice(2)
const ott = Number(ottText)
if (
  !Number.isSafeInteger(ott) ||
  (mark !== `yes` && mark !== `no` && mark !== `review`)
) {
  throw new Error(`Pass an OTT, then yes, no, or review`)
}
const answers = readOverrideAnswers()
if (mark === `review`) {
  answers.delete(ott)
} else {
  answers.set(ott, mark === `yes`)
}
writeOverrideAnswers(answers)
