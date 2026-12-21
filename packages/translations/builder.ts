export const builder = `
builtIn|Use a preset|ዝግጁ ሞዴል|Moodeela qophaaʼe|ድሉው ሞዴል
buildOwn|Build your own|የራስዎን ይፍጠሩ|Kan mataa keetii ijaari|ናትኩም ፍጠሩ
customModel|Custom model|አዲስ ሞዴል|Moodeela haaraa|ሓድሽ ሞዴል
tryExample|Try an example|ምሳሌ ይሞክሩ|Fakkeenya yaali|ኣብነት ፈትኑ
examplePath|Available → Student: Borrow book → On loan|ይገኛል → ተማሪ: መጽሐፍ ይዋሳል → ተውሷል|Ni jira → Barataa: Kitaaba liqeeffata → Liqeeffame|ይርከብ → ተምሃራይ: መጽሓፍ ይልቃሕ → ተለቂሑ
returnPath|On loan → Librarian: Return book → Available|ተውሷል → ቤተ መጻሕፍት ሠራተኛ: ይመልሳል → ይገኛል|Liqeeffame → Hojjetaa mana kitaabaa: Deebisa → Ni jira|ተለቂሑ → ሰራሕተኛ ቤት መጻሕፍቲ: ይመልስ → ይርከብ
draftRules|Draft rules|ደንቦችን ያርቅቁ|Seera wixineessi|ሕግታት ንደፉ
localDraft|Offline draft|ከመስመር ውጭ ረቂቅ|Wixinee interneetii malee|ናይ ኦፍላይን ንድፊ
draftTip|Try “Only managers can approve requests” in English, or use one line per action in any language.|በማንኛውም ቋንቋ ለእያንዳንዱ ድርጊት አንድ መስመር ይጠቀሙ።|Afaan kamiinuu gocha tokko sarara tokko irratti barreessi.|ብዝኾነ ቋንቋ ንነፍሲ ወከፍ ተግባር ሓደ መስመር ተጠቐሙ።
draftFormat|State → Actor: Action → Next state|ሁኔታ → ተዋናይ: ድርጊት → ቀጣይ ሁኔታ|Haala → Raawwataa: Gocha → Haala itti aanu|ኩነታት → ፈጻሚ: ተግባር → ዝቕጽል ኩነታት
phraseDraft|Actor and action found. Review the suggested states and both possible rules.|ተዋናይና ድርጊት ተለይተዋል። ሁኔታዎቹንና ሁለቱን ደንቦች ይገምግሙ።|Raawwataa fi gochi argamaniiru. Haalotaa fi seerota lamaan ilaali.|ፈጻምን ተግባርን ተረኺቦም። ኩነታትን ክልቲኡ ሕግታትን ገምግሙ።
pathDraft|Your steps form the first rule. The second changes what happens if the first action repeats.|የእርስዎ ደረጃዎች የመጀመሪያው ደንብ ናቸው። ሁለተኛው የመጀመሪያው ድርጊት ሲደገም ውጤቱን ይቀይራል።|Tarkaanfiin kee seera jalqabaati. Inni lammaffaan yoo gochi jalqabaa irra deebiʼame buʼaa jijjiira.|ስጉምትታትኩም ቀዳማይ ሕጊ ይፈጥሩ። እቲ ካልኣይ ተግባር ምስ ዝድገም ውጽኢት ይቕይር።
manualDraft|No clear steps found. These are placeholders. Edit them to match your requirement.|ግልጽ ደረጃዎች አልተገኙም። ምሳሌዎቹን ለመስፈርትዎ ያስተካክሉ።|Tarkaanfiin ifaa hin argamne. Fakkeenyota kana akka ulaagaatti gulaali.|ንጹር ስጉምቲ ኣይተረኽበን። ነዞም ኣብነታት ከም መዐቀኒኹም ኣመሓይሹ።
replaceDraft|Replace draft|ረቂቁን ይተኩ|Wixinee bakka buusi|ንድፊ ተክኡ
draftActor|User|ተጠቃሚ|Fayyadamaa|ተጠቃሚ
anotherActor|Other user|ሌላ ተጠቃሚ|Fayyadamaa biraa|ካልእ ተጠቃሚ
draftAction|Submit request|ጥያቄ ያቅርቡ|Gaaffii dhiheessi|ሕቶ ኣቕርቡ
draftInitial|Pending|በመጠባበቅ ላይ|Eeggachaa jira|ኣብ ምጽባይ
draftEnd|Completed|ተጠናቋል|Xumurame|ተዛዚሙ
repeatYes|Allow repeat|መድገም ይፈቀዳል|Irra deebiʼuu hayyami|ምድጋም ፍቐዱ
repeatNo|Block repeat|መድገም ይከልክሉ|Irra deebiʼuu dhorki|ምድጋም ከልክሉ
asWritten|As written|እንደተጻፈው|Akkuma barreeffametti|ከም ዝተጻሕፈ
restricted|Named role only|የተጠቀሰው ሚና ብቻ|Gahee eerame qofa|ዝተጠቕሰ ተራ ጥራይ
openAccess|Both roles|ሁለቱም ሚናዎች|Gahee lamaan|ክልቲኡ ተራታት
modelName|Model name|የሞዴል ስም|Maqaa moodeelaa|ስም ሞዴል
states|States|ሁኔታዎች|Haalota|ኩነታት
removeItem|Remove|አስወግድ|Haqi|ኣልግስ
addRule|Add rule|ደንብ ጨምር|Seera dabali|ሕጊ ወስኽ
ruleLabel|Rule name|የደንብ ስም|Maqaa seeraa|ስም ሕጊ
behavior|Compare rules|ደንቦችን ያነጻጽሩ|Seerota wal bira qabi|ሕግታት ኣነጻጽሩ
cellHint|For each starting state, deny the action or select the state it leads to. Denied actions leave the state unchanged.|ለእያንዳንዱ ሁኔታ ድርጊቱን ይከልክሉ ወይም ቀጣዩን ሁኔታ ይምረጡ። የተከለከለ ድርጊት ሁኔታውን አይቀይርም።|Haala jalqabaa hundaaf gocha dhorki ykn haala itti aanu fili. Gocha dhorkameen haalli hin jijjiiramu.|ንነፍሲ ወከፍ ኩነታት ተግባር ከልክሉ ወይ ቀጻሊ ኩነታት ምረጹ። ዝተኸልከለ ተግባር ኩነታት ኣይቕይርን።
invalidDraft|Fill in all fields. Use distinct state names, rule names and actor–action pairs.|ሁሉንም መስኮች ይሙሉ። ልዩ የሁኔታ፣ የደንብ እና የተዋናይ ድርጊት ስሞችን ይጠቀሙ።|Dirree hunda guuti. Maqaawwan haalotaa, seerotaa fi gocha raawwataa adda addaa fayyadami.|ኩሎም ቦታታት ምልኡ። ፍሉያት ስማት ኩነታት፣ ሕግታትን ተግባራትን ተጠቐሙ።
modelConfirm|I reviewed these rules. Share the options with participants and use them for simulations and tests.|ደንቦቹን ገምግሜአለሁ። ምርጫዎቹን ለተሳታፊዎች ያጋሩና ለማስመሰልና ለሙከራ ይጠቀሙ።|Seerota kana ilaaleera. Filannoowwan hirmaattotaaf qoodi, fakkeessaa fi qorannoof itti fayyadami.|ነዞም ሕግታት ገምጊመዮም። ምርጫታት ንተሳተፍቲ ኣካፍሉን ንምምሳልን ንፈተናን ተጠቐሙሎም።
`
