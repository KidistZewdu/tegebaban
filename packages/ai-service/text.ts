// Language order matches the user interface. The checks are review prompts, never proof.
import type { Lang } from '../simulation-engine/index'

const copy = {
  access: [
    'Specify who may perform this action and how their identity is verified.',
    'ይህን ተግባር ማን ማከናወን እንደሚችልና ማንነታቸው እንዴት እንደሚረጋገጥ ይግለጹ።',
    'Eenyutu gocha kana raawwachuu akka dandaʼuu fi eenyummaan isaa akkamitti akka mirkanaaʼu ibsi.',
    'ነዚ ተግባር መን ክፍጽሞ ከም ዝኽእልን መንነቱ ብኸመይ ከም ዝረጋገጽን ግለጽ።',
  ],
  privacy: [
    'List personal data visible to each role. Set a retention period and a deletion rule.',
    'ለእያንዳንዱ ሚና የሚታየውን የግል መረጃ ይዘርዝሩ። የማቆያ ጊዜና የማጥፊያ ደንብ ይወስኑ።',
    'Odeeffannoo dhuunfaa gahee hundaaf mulʼatu tarreessi. Yeroo tursiisuu fi seera haquu murteessi.',
    'ንነፍሲ ወከፍ ተራ ዝርአ ውልቃዊ ሓበሬታ ዘርዝር። ግዜ ምዕቃብን ሕጊ ምድምሳስን ወስን።',
  ],
  rejection: [
    'Define the response to a denied request. Check that it reveals no private data.',
    'ለተከለከለ ጥያቄ የሚሰጠውን ምላሽ ይግለጹ። የግል መረጃ እንዳያሳይ ያረጋግጡ።',
    'Deebii gaaffii didameef kennamu ibsi. Odeeffannoo dhuunfaa akka hin saaxille mirkaneessi.',
    'ንዝተነጽገ ሕቶ ዝወሃብ መልሲ ግለጽ። ውልቃዊ ሓበሬታ ከም ዘየቃልዕ ኣረጋግጽ።',
  ],
  mismatch: [
    'The same action has different effects. Confirm whose access takes precedence.',
    'ተመሳሳይ ተግባር የተለያዩ ውጤቶች አሉት። የማን ፈቃድ ቅድሚያ እንደሚያገኝ ያረጋግጡ።',
    'Gochi tokko buʼaa adda addaa qaba. Hayyamni eenyuu akka dursu mirkaneessi.',
    'ሓደ ተግባር ዝተፈላለየ ውጽኢት ኣለዎ። ፍቓድ መን ቀዳምነት ከም ዝረክብ ኣረጋግጽ።',
  ],
  ai: [
    'Confirm the agent’s assumption before implementation.',
    'ሥራ ከመጀመርዎ በፊት የወኪሉን ግምት ያረጋግጡ።',
    'Hojiirra oolchuu dura tilmaama bakka buʼichaa mirkaneessi.',
    'ቅድሚ ትግባረ ግምት ናይቲ ወኪል ኣረጋግጽ።',
  ],
  verify: [
    'Confirm access and privacy rules with the project owner.',
    'የመዳረሻና የግላዊነት ደንቦችን ከፕሮጀክቱ ባለቤት ጋር ያረጋግጡ።',
    'Seera hayyamaa fi iccitii abbaa pirojektii waliin mirkaneessi.',
    'ሕግታት ፍቓድን ብሕታውነትን ምስ ዋና ፕሮጀክት ኣረጋግጽ።',
  ],
  retry: [
    'What happens when the same request arrives twice?',
    'ተመሳሳይ ጥያቄ ሁለት ጊዜ ቢደርስ ምን ይሆናል?',
    'Gaaffiin tokko yeroo lama yoo dhufe maaltu taʼa?',
    'ሓደ ዓይነት ሕቶ ክልተ ግዜ እንተ መጸ እንታይ ይኸውን?',
  ],
  agree: [
    'The selected rules produce the same outcomes for every reachable action in this model.',
    'በዚህ ሞዴል ሊከናወኑ ለሚችሉ ተግባራት ሁሉ የተመረጡት ደንቦች ተመሳሳይ ውጤት ይሰጣሉ።',
    'Seeronni filataman gochaalee moodeela kana keessatti dandaʼaman hundaaf buʼaa wal fakkaatu kennu.',
    'እቶም ዝተመርጹ ሕግታት ኣብዚ ሞዴል ንዝከኣሉ ተግባራት ኩሎም ተመሳሳሊ ውጽኢት ይህቡ።',
  ],
  needTwo: [
    'Two interpretations are needed for a comparison.',
    'ለማነጻጸር ሁለት ትርጓሜዎች ያስፈልጋሉ።',
    'Walbira qabuuf hiikawwan lama barbaachisu.',
    'ንምንጽጻር ክልተ ትርጉማት የድልዩ።',
  ],
} as const

export function message(lang: Lang, key: keyof typeof copy) {
  return copy[key][{ en: 0, am: 1, om: 2, ti: 3 }[lang]]
}
