export type ScenarioId =
  | "home"
  | "work"
  | "career"
  | "oracle"
  | "wealth"
  | "love"
  | "study"
  | "travel";

export type DerivationMode = "time" | "sit";

export interface TrigramInfo {
  id: number;
  name: string;
  nature: string;
  element: "金" | "木" | "水" | "火" | "土";
  symbol: string;
  dir: string;
  center: number;
  lines: [number, number, number]; // bottom-to-top (1 = yang, 0 = yin)
  colorTip: string;
  opp: number;
}

export interface MountainInfo {
  name: string;
  deg: number;
  gua: number;
}

export interface HexagramTuple {
  num: number;
  name: string;
  trait: string;
  classic: string;
  modern: string;
  yi: string;
  ji: string;
}

export interface ScenarioMeta {
  id: ScenarioId;
  offset: number;
  label: string;
  hint: string;
  seal: [string, string, string, string];
  titlePrefix: string;
  lead: (upper: TrigramInfo, lower: TrigramInfo, hex: HexagramTuple) => string;
}

export interface ShichenInfo {
  idx: number;
  name: string;
  range: string;
  gua: number;
}

export interface AuspiciousTarget {
  gua: TrigramInfo;
  deg: number;
  mtnName: string;
  yaoLabel: string;
  note: string;
}

export type ResonanceTier = "none" | "outer" | "near" | "locked";

export interface ResonanceState {
  target: AuspiciousTarget;
  delta: number;
  /** 0 (far) to 1 (dead-on target center) within ±30° */
  proximity: number;
  tier: ResonanceTier;
  isAuspicious: boolean;
}

export interface ReadingResult {
  deg: number;
  mtn: MountainInfo & { idx: number };
  upper: TrigramInfo;
  lower: TrigramInfo;
  oppGua: TrigramInfo;
  oppMtn: MountainInfo;
  shichen: ShichenInfo;
  hex: HexagramTuple;
  wuxing: string;
  derivationText: string;
  sixLinesTopDown: number[];
  scenario: ScenarioId;
  resonance: ResonanceState;
}

// Later Heaven Bagua (后天八卦 / 文王八卦)
export const TRIGRAMS: readonly TrigramInfo[] = [
  { id: 0, name: "乾", nature: "天", element: "金", symbol: "☰", dir: "西北", center: 315, lines: [1, 1, 1], colorTip: "金属、素白、雅灰，宜利落开阔", opp: 4 },
  { id: 1, name: "兑", nature: "泽", element: "金", symbol: "☱", dir: "正西", center: 270, lines: [1, 1, 0], colorTip: "暖金、象牙白、圆润器物，宜清谈悦心", opp: 3 },
  { id: 2, name: "离", nature: "火", element: "火", symbol: "☲", dir: "正南", center: 180, lines: [1, 0, 1], colorTip: "暖光、朱砂、温润木色，宜明亮通透", opp: 5 },
  { id: 3, name: "震", nature: "雷", element: "木", symbol: "☳", dir: "正东", center: 90,  lines: [1, 0, 0], colorTip: "青翠、原木、绿植，宜生机勃发", opp: 1 },
  { id: 4, name: "巽", nature: "风", element: "木", symbol: "☴", dir: "东南", center: 135, lines: [0, 1, 1], colorTip: "竹青、柔和通风、轻盈织物，宜流动舒畅", opp: 0 },
  { id: 5, name: "坎", nature: "水", element: "水", symbol: "☵", dir: "正北", center: 0,   lines: [0, 1, 0], colorTip: "墨蓝、玄黑、静水玻璃，宜沉静专注", opp: 2 },
  { id: 6, name: "艮", nature: "山", element: "土", symbol: "☶", dir: "东北", center: 45,  lines: [0, 0, 1], colorTip: "赭石、陶土、稳重书柜，宜沉淀止定", opp: 7 },
  { id: 7, name: "坤", nature: "地", element: "土", symbol: "☷", dir: "西南", center: 225, lines: [0, 0, 0], colorTip: "暖棕、大地米黄、棉麻材质，宜包容蓄力", opp: 6 }
];

// Twenty-Four Mountains (地盘正针二十四山, 15° each, 子 = 0°)
export const MOUNTAINS: readonly MountainInfo[] = [
  { name: "子", deg: 0,   gua: 5 }, { name: "癸", deg: 15,  gua: 5 },
  { name: "丑", deg: 30,  gua: 6 }, { name: "艮", deg: 45,  gua: 6 }, { name: "寅", deg: 60,  gua: 6 },
  { name: "甲", deg: 75,  gua: 3 }, { name: "卯", deg: 90,  gua: 3 }, { name: "乙", deg: 105, gua: 3 },
  { name: "辰", deg: 120, gua: 4 }, { name: "巽", deg: 135, gua: 4 }, { name: "巳", deg: 150, gua: 4 },
  { name: "丙", deg: 165, gua: 2 }, { name: "午", deg: 180, gua: 2 }, { name: "丁", deg: 195, gua: 2 },
  { name: "未", deg: 210, gua: 7 }, { name: "坤", deg: 225, gua: 7 }, { name: "申", deg: 240, gua: 7 },
  { name: "庚", deg: 255, gua: 1 }, { name: "酉", deg: 270, gua: 1 }, { name: "辛", deg: 285, gua: 1 },
  { name: "戌", deg: 300, gua: 0 }, { name: "乾", deg: 315, gua: 0 }, { name: "亥", deg: 330, gua: 0 },
  { name: "壬", deg: 345, gua: 5 }
];

const RAW_HEXAGRAMS: Record<string, [number, string, string, string, string, string, string]> = {
  "0-0": [1, "乾为天", "刚健中正", "天行健，君子以自强不息。", "天的运行刚劲不息，人也应持续精进、永不松懈。", "主动立项、制定长远目标、果断担当", "刚愎自用、急躁冒进"],
  "7-7": [2, "坤为地", "厚德载物", "地势坤，君子以厚德载物。", "大地宽厚顺承，人应涵养器量，包容万物与众人。", "倾听协作、夯实基础、顺势承接", "孤军硬闯、急于抢功"],
  "5-3": [3, "水雷屯", "初生蓄势", "云雷屯，君子以经纶。", "云雷交汇、万物初生未定，宜理清头绪、统筹规划。", "梳理脉络、小步试错、寻找盟友", "贸然全押、半途而废"],
  "6-5": [4, "山水蒙", "启蒙明理", "山下出泉，蒙；君子以果行育德。", "山下涌出清泉、启迪蒙昧，宜踏实行事、涵养品德。", "虚心请教、查证细节、系统学习", "凭经验臆断、盲目拍板"],
  "5-0": [5, "水天需", "静候良机", "云上于天，需；君子以饮食宴乐。", "云聚天空尚未降雨，宜安然休整、从容等待时机成熟。", "养精蓄锐、准备预案、从容等待", "焦躁催促、强行破局"],
  "0-5": [6, "天水讼", "明辨止争", "天与水违行，讼；君子以作事谋始。", "天升水降、方向相背易生争执，凡事须在动议之初定好规矩。", "明确边界、留存书面契约、居中调解", "意气争胜、口舌纠缠"],
  "7-5": [7, "地水师", "严明统筹", "地中有水，师；君子以容民畜众。", "地下蕴藏众水、聚而成势，宜宽厚待人、凝聚团队力量。", "明确分工、纪律推进、凝聚团队", "权责不清、情绪化指挥"],
  "5-7": [8, "水地比", "亲仁协和", "地上有水，比；先王以建万国，亲诸侯。", "水润大地、彼此相依，宜广结善缘、与同道亲近协作。", "深化合作、主动联结、互利共赢", "犹豫观望、错失同盟"],
  "4-0": [9, "风天小畜", "微积成势", "风行天上，小畜；君子以懿文德。", "清风拂过天际、力量尚微，宜先修养内功、点滴蓄积。", "打磨细节、小步优化、修养内功", "好高骛远、大动干戈"],
  "0-1": [10, "天泽履", "谨行守礼", "上天下泽，履；君子以辨上下，定民志。", "天高泽低、秩序井然，处事须分清主次礼节，步步稳妥。", "按章办事、稳健应对强手、保持礼节", "轻率越界、掉以轻心"],
  "7-0": [11, "地天泰", "通泰交融", "天地交，泰；后以财成天地之道。", "天地之气交融畅通，宜顺应大势、合理规划以成大事。", "跨界沟通、推进核心合作、舒展布局", "安逸懈怠、忽视隐忧"],
  "0-7": [12, "天地否", "韬光守正", "天地不交，否；君子以俭德辟难。", "上下闭塞不通，宜收敛锋芒、节俭守正以避开消耗与风险。", "收敛锋芒、排查阻塞、固守本心", "强求共识、盲目扩张"],
  "0-2": [13, "天火同人", "志同道合", "天与火，同人；君子以类族辨物。", "火光上照苍穹、光明坦荡，宜求同存异、聚拢志同道合者。", "公开展现愿景、聚拢同频伙伴、开放讨论", "拉帮结派、私心过重"],
  "2-0": [14, "火天大有", "顺天依时", "火在天上，大有；君子以遏恶扬善，顺天休命。", "烈日当空、万物丰盛，宜扬善克私、顺应天时守住成果。", "公开展示成果、把握窗口期、大方分享", "骄矜自满、独占利禄"],
  "7-6": [15, "地山谦", "谦尊而光", "地中有山，谦；君子以裒多益寡，称物平施。", "高山藏于大地、内实外虚，宜谦逊平衡、损多余而补不足。", "低调务实、平衡各方利益、归功团队", "炫耀张扬、自我膨胀"],
  "3-7": [16, "雷地豫", "顺势悦动", "雷出地奋，豫；先王以作乐崇德。", "春雷破土、万物振奋，宜顺势鼓舞人心，同时保持警觉。", "顺势启动企划、激发士气、提前备险", "沉溺享乐、乐极忘备"],
  "1-3": [17, "泽雷随", "随机应变", "泽中有雷，随；君子以向晦入宴息。", "雷潜泽中、动静有时，宜顺应节奏灵活应变，该休则休。", "灵活调整方案、顺应客观节奏、劳逸结合", "固执己见、随波逐流"],
  "6-4": [18, "山风蛊", "革故鼎新", "山下有风，蛊；君子以振民育德。", "风阻山下、积弊易生，宜振作精神、大刀阔斧整治旧患。", "清理历史遗留、重构流程、果断除弊", "敷衍拖延、粉饰问题"],
  "7-1": [19, "地泽临", "亲临督导", "泽上有地，临；君子以教思无穷，容保民无疆。", "高地临于大泽、以诚相待，宜深入一线耐心引导、宽厚包容。", "深入一线、诚恳指导、乘势推进", "高高在上、缺乏长远预判"],
  "4-7": [20, "风地观", "静观全局", "风行地上，观；先王以省方观民设教。", "清风吹遍大地、洞悉四方，宜跳出局部冷静观察全局趋势。", "跳出局部审视、调研趋势、沉淀洞察", "匆忙下结论、只见树木"],
  "2-3": [21, "火雷噬嗑", "明断除障", "雷电噬嗑；先王以明罚敕法。", "雷电交作、破除梗阻，宜明辨是非、立好规矩果断打通卡点。", "直面关键卡点、明确规则、果断裁决", "优柔寡断、苛责过严"],
  "6-2": [22, "山火贲", "文质彬彬", "山下有火，贲；君子以明庶政，无敢折狱。", "晚霞映照山峦、光彩雅致，宜润色细节与审美，大事仍须慎断。", "打磨视觉与表达、注重仪式美感、锦上添花", "华而不实、本末倒置"],
  "6-7": [23, "山地剥", "止损守根", "山附于地，剥；上以厚下安宅。", "山体剥落、势能走低，宜先稳固根基、照顾好基本盘再图后计。", "削减冗余消耗、保护核心资产、以静制动", "逆势硬扛、盲目抄底"],
  "7-3": [24, "地雷复", "一阳来复", "雷在地中，复；先王以至日闭关。", "雷声初动于地下、生机刚萌，宜暂且静养复盘、呵护新起点。", "重启新周期、呵护萌芽创意、定期复盘", "操之过急、反复无常"],
  "0-3": [25, "天雷无妄", "真诚守正", "天下雷行，物与无妄；先王以茂对时育万物。", "天雷震动、万物回归本真，宜顺应规律踏实做事，切忌妄念。", "依循本心与规律、脚踏实地、坦荡行事", "投机取巧、妄生奢念"],
  "6-0": [26, "山天大畜", "厚积薄发", "天在山中，大畜；君子以多识前言往行。", "山中蕴藏厚重能量，宜多学前人经验与智慧，厚积而后发。", "深度沉淀知识、积累资源、借镜前人", "浅尝辄止、急于变现"],
  "6-3": [27, "山雷颐", "慎言节养", "山下有雷，颐；君子以慎言语，节饮食。", "如口含物、重在滋养，宜管住言语、节制欲望与信息摄入。", "注重身心调养、谨言慎行、筛选优质信息", "口无遮拦、过度透支"],
  "1-4": [28, "泽风大过", "非常担当", "泽灭木，大过；君子以独立不惧，遁世无闷。", "大水漫过林木、压力超常，宜保持定力独立担当、不随众慌乱。", "非常时期果断破局、稳固承重结构", "孤注一掷、忽视支撑"],
  "5-5": [29, "坎为水", "习坎行险", "水洊至，习坎；君子以常德行，习教事。", "险流接连而至，宜像流水般守住本心、反复磨炼技能以度难关。", "保持定力、反复演练、以柔韧穿行难关", "心神慌乱、侥幸应付"],
  "2-2": [30, "离为火", "明照四方", "明两作，离；大人以继明照于四方。", "双火相继、光明延续，宜以清晰通透的表达与正念照亮周遭。", "创意表达、清晰沟通、依附正道发光", "焦灼内耗、锋芒毕露"],
  "1-6": [31, "泽山咸", "至诚相感", "山上有泽，咸；君子以虚受人。", "山泽通气、以心相感，宜放空成见、虚心接纳他人真诚交流。", "虚怀若谷、真诚共鸣、建立深度信任", "心浮气躁、敷衍应付"],
  "3-4": [32, "雷风恒", "久于其道", "雷风，恒；君子以立不易方。", "雷风相伴、长久不息，宜认准方向坚持长期主义，不轻易动摇。", "坚持长期主义、稳定节奏、在变化中守核心", "朝令夕改、墨守僵化"],
  "0-6": [33, "天山遁", "知机而退", "天下有山，遁；君子以远小人，不恶而严。", "天高不可攀、适时抽身，宜保持体面距离，远离无谓消耗。", "战略留白、远离消耗、优雅保持距离", "恋栈消耗、正面硬碰"],
  "3-0": [34, "雷天大壮", "正大而壮", "雷在天上，大壮；君子以非礼弗履。", "雷声震天、势头正盛，越强盛越要守规矩、不越雷池半步。", "势强更须守规矩、集中力量办正事", "恃强凌弱、冲动失度"],
  "2-7": [35, "火地晋", "明出地上", "明出地上，晋；君子以自昭明德。", "旭日升出大地、蒸蒸日上，宜主动展现才华与成果、稳步晋升。", "积极争取曝光、主动汇报进展、稳步上升", "急功近利、忽略根基"],
  "7-2": [36, "地火明夷", "晦明守志", "明入地中，明夷；君子以莅众，用晦而明。", "光明暂隐地下，宜外显柔和低调、内心保持清醒，静待天明。", "内明外柔、低调蓄力、避开锋芒", "强出风头、意气用事"],
  "4-2": [37, "风火家人", "齐家定内", "风自火出，家人；君子以言有物而行有恒。", "风由内火生发、先安其内，宜说话实在、做事有恒、理顺内部。", "理顺内部秩序、言行一致、关怀身边人", "内耗失和、言而无信"],
  "2-1": [38, "火泽睽", "求同存异", "上火下泽，睽；君子以同而异。", "火上泽下、性情各异，宜在大方向求同，同时尊重彼此差异。", "尊重视角差异、先从微小共识切入", "强求一致、扩大分歧"],
  "5-6": [39, "水山蹇", "反身修德", "山上有水，蹇；君子以反身修德。", "前有险阻难以直行，宜先停步反求诸己、修补短板再寻出路。", "遇阻先暂停自省、绕道借力、寻求智者", "盲目硬冲、怨天尤人"],
  "3-5": [40, "雷水解", "豁然开解", "雷雨作，解；君子以赦过宥罪。", "雷雨交作、郁结顿解，宜宽容过往疏失、趁势轻装向前。", "趁机化解旧结、轻装前行、宽容释怀", "反复翻旧账、错失解套期"],
  "6-1": [41, "山泽损", "损己益道", "山下有泽，损；君子以惩忿窒欲。", "减损多余以滋养核心，宜克制急躁与贪念，做减法反而增益。", "做减法聚焦核心、克制情绪、以诚待人", "贪多嚼不烂、情绪失控"],
  "4-3": [42, "风雷益", "见善则迁", "风雷，益；君子以见善则迁，有过则改。", "风助雷势、彼此增益，看到优点立刻学习，发现过失果断改正。", "借势发力、快速吸收长处、果断改过", "犹豫不决、固步自封"],
  "1-0": [43, "泽天夬", "果断决断", "泽上于天，夬；君子以施禄及下，居德则忌。", "水满将决、当断则断，宜坦荡分利、切忌居功自傲而埋隐患。", "坦荡公开立场、果断断舍离、恩威并施", "暗中操作、情绪爆发"],
  "0-4": [44, "天风姤", "慎察初萌", "天下有风，姤；后以施命诰四方。", "清风吹遍天下、偶遇新变量，宜敏锐察觉苗头、清晰定调把关。", "敏锐洞察突发契机或变量、把好第一关", "放任隐患、轻信巧遇"],
  "1-7": [45, "泽地萃", "聚众成业", "泽上于地，萃；君子以除戎器，戒不虞。", "众水汇于大泽、人气鼎盛，宜整合资源的同时提前备好风控。", "整合资源与人脉、组织雅集共创、备好风控", "人多嘴杂、疏于防备"],
  "7-4": [46, "地风升", "积小成高", "地中生木，升；君子以顺德，积小以高大。", "草木破土生长，宜顺势踏实积累、由小到大稳步攀升。", "踏实攀登、拜访贵人、循序渐进", "拔苗助长、心浮气躁"],
  "1-5": [47, "泽水困", "困而不失", "泽无水，困；君子以致命遂志。", "大泽干涸、处境受限，宜稳住心志、不失原则，在逆境中守节。", "少说多做、守住底线与心气、静待转机", "怨怼倾诉、丧失定力"],
  "5-4": [48, "水风井", "养而不穷", "木上有水，井；君子以劳民劝相。", "井水甘冽、取之不竭，宜持续打磨底层本事，彼此互助共赢。", "打磨可复用的核心能力、持续提供价值", "功亏一篑、忽略维护"],
  "1-2": [49, "泽火革", "顺时变革", "泽中有火，革；君子以治历明时。", "水火相激、新旧交替，宜认清时势节点，条件成熟时果断革新。", "时机成熟果断革新、明确新旧过渡节点", "无备乱改、优柔守旧"],
  "2-4": [50, "火风鼎", "取新稳器", "木上有火，鼎；君子以正位凝命。", "木燃火旺、鼎器稳固，宜端正格局、汇聚良才，稳扎稳打成大器。", "确立稳固架构、汇聚贤才、酿造精品", "根基未稳、轻率折腾"],
  "3-3": [51, "震为雷", "震警致福", "洊雷，震；君子以恐惧修省。", "惊雷连响、震动心神，宜借突发变化警醒自省，稳住阵脚反得福。", "以突发变化为警醒、迅速自检并稳住心态", "惊慌失措、麻痹大意"],
  "6-6": [52, "艮为山", "知止而定", "兼山，艮；君子以思不出其位。", "群山巍然不动，宜专注当下本分、适时停下沉淀，不胡思乱想。", "专注当下本分、适时停顿沉淀、清心静虑", "思虑过界、盲动焦虑"],
  "4-6": [53, "风山渐", "循序渐进", "山上有木，渐；君子以居贤德善俗。", "山上林木缓缓成林，凡事急不得，按部就班深耕方能行稳致远。", "按部就班推进、重流程与节奏、细水长流", "跳跃冒进、急于求成"],
  "3-1": [54, "雷泽归妹", "审明终始", "泽上有雷，归妹；君子以永终知敝。", "情绪易动、容易一时兴起，做事须看清长远结局，提前规避弊端。", "明确长远定位、权衡利弊、守好分寸", "一时冲动、模糊主次"],
  "3-2": [55, "雷火丰", "丰盛宜中", "雷电皆至，丰；君子以折狱致刑。", "雷电齐鸣、声势丰盛，宜趁盛期明断高效，同时谨防盛极而衰。", "趁全盛期高效推进、保持日中之明与警觉", "盛极而骄、暗藏疏漏"],
  "2-6": [56, "火山旅", "行旅慎稳", "山上有火，旅；君子以明慎用刑，而不留狱。", "身处行旅客场，宜保持清醒审慎、灵活守礼，不恋战不拖延。", "轻装灵活、尊重客场规则、谦和处世", "喧宾夺主、固执对抗"],
  "4-4": [57, "巽为风", "顺入申命", "随风，巽；君子以申命行事。", "清风绵绵不断、无孔不入，宜以柔和而持续的沟通推进落实。", "反复清晰传达、柔韧渗透、顺势引导", "摇摆不定、缺乏主见"],
  "1-1": [58, "兑为泽", "和悦共进", "丽泽，兑；君子以朋友讲习。", "双泽相连、彼此滋润，宜以和悦坦诚之心切磋交流、携手共进。", "愉悦交流、结伴共学、以诚相待", "甜言失实、流于敷衍"],
  "4-5": [59, "风水涣", "涣散归心", "风行水上，涣；先王以享于帝立庙。", "微风吹散冰坚、化僵为活，宜借共同愿景凝聚人心、破除隔阂。", "化解隔阂僵局、确立共同信念凝聚人心", "放任离散、缺乏核心"],
  "5-1": [60, "水泽节", "有度则亨", "泽上有水，节；君子以制数度，议德行。", "水满则溢、贵在有度，宜设好预算与边界，张弛有度方能长久。", "设定清晰预算与边界、张弛有度", "过度严苛、毫无节制"],
  "4-1": [61, "风泽中孚", "中虚至信", "泽上有风，中孚；君子以议狱缓死。", "风感水面、至诚无伪，以真心守信待人，自然赢得深厚信任。", "以诚感人、兑现承诺、坦诚透明沟通", "猜忌试探、言行不一"],
  "3-6": [62, "雷山小过", "小事可为", "山上有雷，小过；君子以行过乎恭，丧过乎哀，用过乎俭。", "声势虽大而根基宜稳，当下适合精耕小事，处世宁可更谦逊节俭。", "精耕小目标、谦恭节俭、宁稳勿大", "好大喜功、越级冒险"],
  "5-2": [63, "水火既济", "既济防微", "水在火上，既济；君子以思患而预防之。", "大事已成、水火调和，最忌松懈大意，须居安思危做好收尾防护。", "做好收尾复盘、建立防呆机制、居安思危", "功成松懈、忽视图变"],
  "2-5": [64, "火水未济", "慎终如始", "火在水上，未济；君子以慎辨物居方。", "尚未抵达终点、万象待定，宜仔细辨明轻重缓急，稳步迈好每一步。", "理清轻重缓急、精准定位每一步、保持后劲", "临近终点大意失蹄"]
};

export const SCENARIOS: readonly ScenarioMeta[] = [
  {
    id: "home",
    offset: 0,
    label: "居家",
    hint: "宅室采气 · 空间安居布局",
    seal: ["居", "家", "定", "盘"],
    titlePrefix: "居家布局",
    lead: (u, _l, h) =>
      `居所采气朝向${u.dir}${u.name}宫，合${h.name}之韵。空间营造重在${h.trait}，采光与陈设宜舒朗留白，令宅气清通安宁。`
  },
  {
    id: "work",
    offset: 1,
    label: "工位",
    hint: "案头座向 · 专注效率气场",
    seal: ["工", "位", "定", "盘"],
    titlePrefix: "工位方位",
    lead: (u, _l, h) =>
      `工位面朝${u.dir}${u.name}宫，得${h.name}之象。此向利于${h.yi.split("、")[0]}，案头宜清雅有序，以呼应${u.element}行气韵。`
  },
  {
    id: "career",
    offset: 2,
    label: "事业",
    hint: "进退筹谋 · 合作破局契机",
    seal: ["事", "业", "定", "盘"],
    titlePrefix: "事业筹谋",
    lead: (u, _l, h) =>
      `问事业定向${u.dir}${u.name}宫，逢${h.name}之象。成事关键在于${h.trait}，宜顺势聚焦主轴，先定章法再谋广进。`
  },
  {
    id: "oracle",
    offset: 3,
    label: "问象",
    hint: "静心定向 · 综合易理启示",
    seal: ["问", "象", "定", "盘"],
    titlePrefix: "静心问象",
    lead: (u, _l, h) =>
      `此刻所指${u.dir}${u.name}宫，感应${h.name}卦象。主旨在于${h.trait}，顺应当下势能推进要事，亦须守好边界与火候。`
  },
  {
    id: "wealth",
    offset: 4,
    label: "财运",
    hint: "财气方位 · 开源守成节律",
    seal: ["财", "运", "定", "盘"],
    titlePrefix: "财运取舍",
    lead: (u, _l, h) =>
      `察财气于${u.dir}${u.name}宫，显${h.name}之象。利源重在${h.trait}，正财可循序深耕，动财则宜审明风险、见好知止。`
  },
  {
    id: "love",
    offset: 5,
    label: "姻缘",
    hint: "良缘磁场 · 情感和合之道",
    seal: ["姻", "缘", "定", "盘"],
    titlePrefix: "姻缘和合",
    lead: (u, _l, h) =>
      `问情缘朝向${u.dir}${u.name}宫，得${h.name}之象。相处贵在${h.trait}，以温润坦诚相待，不急于求成则缘分自生温厚。`
  },
  {
    id: "study",
    offset: 6,
    label: "学业",
    hint: "文昌灵感 · 沉淀精进之向",
    seal: ["学", "业", "定", "盘"],
    titlePrefix: "学业文昌",
    lead: (u, _l, h) =>
      `修学问取向${u.dir}${u.name}宫，合${h.name}之德。治学之道宜守${h.trait}，收摄心神深耕根基，灵感与洞见自会水到渠成。`
  },
  {
    id: "travel",
    offset: 7,
    label: "出行",
    hint: "动身方位 · 旅途顺逆节奏",
    seal: ["出", "行", "定", "盘"],
    titlePrefix: "出行方位",
    lead: (u, _l, h) =>
      `此行往${u.dir}${u.name}宫，逢${h.name}之象。行程节奏宜循${h.trait}之道，预留从容余地，遇事不疾不徐则一路顺遂。`
  }
];

export const SCENARIO_MAP: Record<ScenarioId, ScenarioMeta> = Object.fromEntries(
  SCENARIOS.map((item) => [item.id, item])
) as Record<ScenarioId, ScenarioMeta>;

const SHICHEN_LIST: readonly Omit<ShichenInfo, "idx">[] = [
  { name: "子时", range: "23–01", gua: 5 },
  { name: "丑时", range: "01–03", gua: 6 },
  { name: "寅时", range: "03–05", gua: 6 },
  { name: "卯时", range: "05–07", gua: 3 },
  { name: "辰时", range: "07–09", gua: 4 },
  { name: "巳时", range: "09–11", gua: 4 },
  { name: "午时", range: "11–13", gua: 2 },
  { name: "未时", range: "13–15", gua: 7 },
  { name: "申时", range: "15–17", gua: 7 },
  { name: "酉时", range: "17–19", gua: 1 },
  { name: "戌时", range: "19–21", gua: 0 },
  { name: "亥时", range: "21–23", gua: 0 }
];

export function getCurrentShichen(date = new Date()): ShichenInfo {
  const h = date.getHours();
  const idx = Math.floor(((h + 1) % 24) / 2);
  return { idx, ...SHICHEN_LIST[idx] };
}

export function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function shortestAngleDelta(from: number, to: number): number {
  let diff = (to - from) % 360;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return diff;
}

export function getMountainForDeg(deg: number): MountainInfo & { idx: number } {
  const d = normalizeDeg(deg);
  const idx = Math.floor(((d + 7.5) % 360) / 15);
  return { idx, ...MOUNTAINS[idx] };
}

export function getWuxingRelation(elA: string, elB: string): string {
  if (elA === elB) return `${elA}${elB}比和`;
  const sheng: Record<string, string> = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
  const ke: Record<string, string> = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };
  if (sheng[elA] === elB) return `${elA}生${elB}`;
  if (sheng[elB] === elA) return `${elB}生${elA}`;
  if (ke[elA] === elB) return `${elA}克${elB}`;
  if (ke[elB] === elA) return `${elB}克${elA}`;
  return `${elA}${elB}交感`;
}

const CN_NUMS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
export function toChineseNum(n: number): string {
  if (n <= 10) return CN_NUMS[n];
  if (n < 20) return `十${CN_NUMS[n - 10]}`;
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${CN_NUMS[tens]}十${ones ? CN_NUMS[ones] : ""}`;
}

const SCENARIO_AUSPICIOUS_CONFIG: Record<
  Exclude<ScenarioId, "oracle">,
  { guaId: number; mtnName: string; yaoLabel: string; note: string }
> = {
  home: { guaId: 2, mtnName: "午", yaoLabel: "离宫六二", note: "坐北朝南 · 纳明安宅" },
  work: { guaId: 3, mtnName: "卯", yaoLabel: "震宫初九", note: "震木生发 · 专注提效" },
  career: { guaId: 0, mtnName: "乾", yaoLabel: "乾宫九五", note: "刚健中正 · 担当破局" },
  wealth: { guaId: 4, mtnName: "巽", yaoLabel: "巽宫九五", note: "近利市三倍 · 财气流转" },
  love: { guaId: 1, mtnName: "酉", yaoLabel: "兑宫九二", note: "兑泽和悦 · 感通良缘" },
  study: { guaId: 6, mtnName: "艮", yaoLabel: "艮宫敦艮", note: "知止沉淀 · 书山精进" },
  travel: { guaId: 7, mtnName: "坤", yaoLabel: "坤宫六二", note: "西南得朋 · 顺遂安行" }
};

const ELEMENT_GENERATED_BY: Record<TrigramInfo["element"], TrigramInfo["element"]> = {
  木: "火",
  火: "土",
  土: "金",
  金: "水",
  水: "木"
};

export function getAuspiciousTarget(scenario: ScenarioId, shichen = getCurrentShichen()): AuspiciousTarget {
  if (scenario === "oracle") {
    const shichenGua = TRIGRAMS[shichen.gua];
    const targetEl = ELEMENT_GENERATED_BY[shichenGua.element];
    const candidates = TRIGRAMS.filter((t) => t.element === targetEl);
    const gua = candidates[shichen.idx % candidates.length] ?? TRIGRAMS[2];
    const mtn = getMountainForDeg(gua.center);
    return {
      gua,
      deg: gua.center,
      mtnName: mtn.name,
      yaoLabel: `${shichen.name}生${gua.name}`,
      note: `${shichen.name}${shichenGua.element}生${gua.element} · 顺时得气`
    };
  }

  const cfg = SCENARIO_AUSPICIOUS_CONFIG[scenario];
  const gua = TRIGRAMS[cfg.guaId];
  return {
    gua,
    deg: gua.center,
    mtnName: cfg.mtnName,
    yaoLabel: cfg.yaoLabel,
    note: cfg.note
  };
}

export function computeResonance(
  deg: number,
  scenario: ScenarioId,
  shichen = getCurrentShichen()
): ResonanceState {
  const target = getAuspiciousTarget(scenario, shichen);
  const delta = Math.abs(shortestAngleDelta(normalizeDeg(deg), target.deg));
  const proximity = delta <= 30 ? Math.max(0, Math.min(1, 1 - delta / 30)) : 0;

  let tier: ResonanceTier = "none";
  if (delta <= 5) {
    tier = "locked";
  } else if (delta <= 15) {
    tier = "near";
  } else if (delta <= 30) {
    tier = "outer";
  }

  return {
    target,
    delta,
    proximity,
    tier,
    isAuspicious: delta <= 7.5
  };
}

export function computeReading(
  deg: number,
  scenario: ScenarioId,
  mode: DerivationMode
): ReadingResult {
  const d = normalizeDeg(deg);
  const mtn = getMountainForDeg(d);
  const upper = TRIGRAMS[mtn.gua];
  const oppGua = TRIGRAMS[upper.opp];
  const oppMtn = MOUNTAINS[(mtn.idx + 12) % 24];
  const shichen = getCurrentShichen();
  const scen = SCENARIO_MAP[scenario];

  let lower: TrigramInfo;
  let derivationText: string;
  if (mode === "sit") {
    lower = oppGua;
    derivationText = `坐向成卦，以所向${upper.name}为上卦，背靠${lower.name}为下卦。`;
  } else {
    const lowerId = (shichen.gua + (mtn.idx % 3) + scen.offset) % 8;
    lower = TRIGRAMS[lowerId];
    derivationText = `时空合卦，以所向${upper.name}合${shichen.name}${scen.label}成下卦${lower.name}。`;
  }

  const tuple = RAW_HEXAGRAMS[`${upper.id}-${lower.id}`];
  const hex: HexagramTuple = {
    num: tuple[0],
    name: tuple[1],
    trait: tuple[2],
    classic: tuple[3],
    modern: tuple[4],
    yi: tuple[5],
    ji: tuple[6]
  };
  const wuxing = getWuxingRelation(upper.element, lower.element);
  const sixLinesTopDown = [...upper.lines].reverse().concat([...lower.lines].reverse());
  const resonance = computeResonance(d, scenario, shichen);

  return {
    deg: Math.round(d),
    mtn,
    upper,
    lower,
    oppGua,
    oppMtn,
    shichen,
    hex,
    wuxing,
    derivationText,
    sixLinesTopDown,
    scenario,
    resonance
  };
}
