/**
 * 放映馆 · 剧情分栏
 * ─ 按事务所归档；同一事务所的剧集按「添加时间」顺延（addedAt 升序），
 *   因此期数顺序不一定等于故事内的时间线顺序。
 * ─ 角色立绘与台词分离：制作人没有立绘（hasPortrait: false），
 *   月城澪 / 桐生茜使用正式差分立绘（hasPortrait: true，按场景切换差分）。
 * ─ 占位剧情已删除，剧集数据待重写（当前为空）。
 * ─ 进度存储键：stage-intertwine:story:v1（与卡组 / 大厅 / 设置 / 巡演互不覆盖）。
 */

export type StorySpeakerId = 'narrator' | 'producer' | 'mio' | 'akane';
export type StoryCastId = 'producer' | 'mio' | 'akane';
export type StorySceneBg =
  | 'rain_night'
  | 'empty_stage'
  | 'rehearsal'
  | 'curtain_call'
  | 'campus_winter'
  | 'audition_stage'
  | 'club_room';
export type CinemaSectionId = 'story' | 'collection';

export interface StoryCharacter {
  id: StoryCastId;
  name: string;
  nameEn: string;
  role: string;
  /** 是否拥有立绘；制作人明确为 false（无立绘角色） */
  hasPortrait: boolean;
  /** 台词框配色主题 */
  tone: 'amber' | 'moon';
}

export interface StoryMember {
  heroId: string;
  name: string;
}

export interface StoryAgency {
  id: string;
  name: string;
  nameEn: string;
  /** 事务所标志（一位或两位数字 / 符号） */
  mark: string;
  tagline: string;
  description: string;
  /** 添加时间：事务所列表按此升序 */
  addedAt: number;
  members: StoryMember[];
}

export interface StoryScene {
  id: StorySceneBg;
  label: string;
  title: string;
  subtitle: string;
}

export const MIO_EXPR_KEYS = ['gentle', 'smile', 'bright', 'shy', 'soft', 'sing', 'stage', 'quiet'] as const;
export const AKANE_EXPR_KEYS = ['calm', 'plain', 'serious', 'soft', 'tsun', 'shy', 'sigh', 'smirk'] as const;

export interface StoryLine {
  scene: StorySceneBg;
  speaker: StorySpeakerId;
  text: string;
  /** 立绘情绪差分键（mio/akane 对应各自立绘库；旁白/制作人台词时可标注当前台上立绘的反应差分） */
  expr?: string;
}

export interface StoryEpisode {
  id: string;
  agencyId: string;
  title: string;
  titleEn: string;
  /** 添加时间：同事务所剧集按此升序，期数即排序后的序号（从 1 开始） */
  addedAt: number;
  summary: string;
  tagline: string;
  runtime: string;
  cast: StoryCastId[];
  /** 归属偶像的个人剧情；事务所群像剧为空数组 */
  featuredHeroIds: string[];
  scenes: StoryScene[];
  lines: StoryLine[];
}

export interface CinemaSection {
  id: CinemaSectionId;
  label: string;
  labelEn: string;
  blurb: string;
}

export interface StoryProgress {
  version: 1;
  /** 未看完剧集的当前台词下标（0 起） */
  positions: Record<string, number>;
  /** 已完整放映的剧集 id（当前状态标记，重新放映时会暂时移除） */
  completed: string[];
  /** 曾经完整放映过的剧集 id（首次看完解锁剧情卡后永久保留，重温不会清除） */
  completedEver: string[];
}

export const STORY_STORAGE_KEY = 'stage-intertwine:story:v1';

export const CINEMA_SECTIONS: CinemaSection[] = [
  {
    id: 'story',
    label: '剧情',
    labelEn: 'STORY',
    blurb: '按事务所归档的偶像剧情，一期一期，顺序上映。',
  },
  {
    id: 'collection',
    label: '卡池图鉴',
    labelEn: 'COLLECTION',
    blurb: '共演 / 巡演 / 合演三面卡池，按卡牌编号、效果与阵营检索。',
  },
];

export const STORY_NARRATOR = {
  name: '旁白',
  nameEn: 'NARRATION',
  role: 'STAGE NOTE',
} as const;

export const STORY_CHARACTERS: Record<StoryCastId, StoryCharacter> = {
  producer: {
    id: 'producer',
    name: '制作人',
    nameEn: 'PRODUCER',
    role: '990事务所 · 制作人',
    hasPortrait: false,
    tone: 'amber',
  },
  mio: {
    id: 'mio',
    name: '月城澪',
    nameEn: 'TSUKISHIRO MIO',
    role: '苍色偶像 · 月下歌姬',
    hasPortrait: true,
    tone: 'moon',
  },
  akane: {
    id: 'akane',
    name: '桐生茜',
    nameEn: 'KIRYU AKANE',
    role: '苍色偶像 · 职场歌姬',
    hasPortrait: true,
    tone: 'moon',
  },
};

export const STORY_AGENCIES: StoryAgency[] = [
  {
    id: 'agency_990',
    name: '990事务所',
    nameEn: '990 PRODUCTION',
    mark: '990',
    tagline: '把最后一盏灯，留给值得被看见的人。',
    description:
      '从旧剧场街起步的小事务所。没有最耀眼的光，却相信每一束追光都应该有它的主角——现役旗下有神宫寺其方、天隙凛音与和泉渚三位偶像。档案室深处另封存着制作人大学时代的往事：月城澪与桐生茜的个人线《赤金之月前史》。',
    addedAt: 20261224,
    members: [
      { heroId: 'hero_kihou', name: '神宫寺其方' },
      { heroId: 'hero_rinne', name: '天隙凛音' },
      { heroId: 'hero_nagisa', name: '和泉渚' },
    ],
  },
];

/**
 * 放映馆剧集（addedAt 升序即期数顺序）。
 * 《月城澪篇 01》为月城澪与桐生茜共同个人线往事的第一段，后续篇章接续讲述
 * 大学社团岁月、毕业组成【赤金之月】出道，以及命运转折之后制作人仍未放下的遗愿。
 */
export const STORY_EPISODES: StoryEpisode[] = [
  {
    "id": "ep_990_mio_01",
    "agencyId": "agency_990",
    "title": "月城澪篇 01",
    "titleEn": "MIO MEMORIES · EPISODE 01 — FIRST AUDITION",
    "addedAt": 20270102,
    "summary": "大学（偶像学院）一年级的冬天，社团招新最后一天。制作人科的制作人在临时试唱台上听见了月城澪温柔清唱的歌声，被深深吸引，递交了音乐社团的入社申请。几天后推开活动室的门才发现：这一届加入的新人，连同自己在内只有月城澪、桐生茜和制作人三个人；而前辈们将在半年后毕业。",
    "tagline": "三个人的活动室，半首没唱完的歌。",
    "runtime": "约 8 分钟",
    "cast": [
      "producer",
      "mio",
      "akane"
    ],
    "featuredHeroIds": [
      "hero_mio",
      "hero_akane"
    ],
    "scenes": [
      {
        "id": "campus_winter",
        "label": "SCENE 01",
        "title": "十二月的招新布告",
        "subtitle": "DECEMBER · LAST DAY OF CLUB RECRUITMENT"
      },
      {
        "id": "audition_stage",
        "label": "SCENE 02",
        "title": "月光落在试唱台上",
        "subtitle": "THE ACOUSTIC AUDITION"
      },
      {
        "id": "club_room",
        "label": "SCENE 03",
        "title": "活动室里的三个人",
        "subtitle": "THREE NAMES ON THE ROSTER"
      }
    ],
    "lines": [
      {
        "scene": "campus_winter",
        "speaker": "narrator",
        "text": "十二月中旬，傍晚五点四十。偶像学院的冬天来得干脆，太阳刚碰到教学楼顶，呼出来的气就白成一团。"
      },
      {
        "scene": "campus_winter",
        "speaker": "producer",
        "text": "（手好冻……编曲作业里那段钢琴还差四小节，六点前要交到系统里。助教说了，迟交一分钟都不收。）"
      },
      {
        "scene": "campus_winter",
        "speaker": "narrator",
        "text": "制作人把羽绒服拉链拉到最上面，提着电脑绕过中庭的社团招新大道。今天是招新周最后一天，大半帐篷已经在收折叠椅了。"
      },
      {
        "scene": "campus_winter",
        "speaker": "producer",
        "text": "（从音乐社团那个小台子边上绕过去吧……嗯？）"
      },
      {
        "scene": "campus_winter",
        "speaker": "narrator",
        "text": "主路尽头还剩一盏暖黄的小灯。三块舞台板临时拼成的小台子上，竖着块手写的牌子：「音乐社团 · 入社试唱」。风一吹，纸板边角轻轻晃。"
      },
      {
        "scene": "campus_winter",
        "speaker": "narrator",
        "text": "旁边两个抱着宣传册的女生搓着手小声说话。「音乐社团今年居然还在招新？」「听他们社长说，前辈们明年六月就毕业，再招不到人，活动室就要被收回了……」"
      },
      {
        "scene": "campus_winter",
        "speaker": "producer",
        "text": "（明年六月毕业……半年都不到啊。不过跟我这个在制作人科写谱子的人倒也没关系，时间紧张，去看一眼就要迟到了。）"
      },
      {
        "scene": "campus_winter",
        "speaker": "narrator",
        "text": "制作人刚抬脚要走，台上的音箱「滋」地响了一下电流声。一个抱着谱夹的女生走到立麦前，伸手把被风吹歪的谱架轻轻扶正。"
      },
      {
        "scene": "campus_winter",
        "speaker": "mio",
        "text": "「不好意思，麻烦调音台那边稍微等一下……风有点大，会把伴奏吹走的。」",
        "expr": "gentle"
      },
      {
        "scene": "campus_winter",
        "speaker": "narrator",
        "text": "她的声音不大，温温柔柔的，甚至带着点笑意，刚才还在各自聊天的人群，就这么自然而然地静了下来。"
      },
      {
        "scene": "campus_winter",
        "speaker": "mio",
        "text": "「把伴奏关掉吧，清唱就好。」",
        "expr": "smile"
      },
      {
        "scene": "campus_winter",
        "speaker": "producer",
        "text": "（清唱？这台子连个遮风的棚都没有……可她笑起来好安静，像一点都不觉得冷。）"
      },
      {
        "scene": "campus_winter",
        "speaker": "narrator",
        "text": "调音台那边关掉了伴奏推子。声音的世界忽然空下来一块，只剩舞台上那束不太亮的追光落在她肩头。"
      },
      {
        "scene": "campus_winter",
        "speaker": "mio",
        "text": "「那……我开始唱了。」",
        "expr": "soft"
      },
      {
        "scene": "campus_winter",
        "speaker": "narrator",
        "text": "她把谱夹轻轻放在脚边，闭了一下眼睛。我抱着笔记本停在原地，鞋底像被冻在了地砖上。"
      },
      {
        "scene": "campus_winter",
        "speaker": "producer",
        "text": "（就听一句。迟到一分钟也是迟到，反正都迟到了，先听一句再去想作业的事也一样。）"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "第一句旋律出来的时候，制作人愣了很久。那声音清亮却又柔和，像冬夜里落在窗台上的月光——有着让人忍不住想靠近一点的魔力。"
      },
      {
        "scene": "audition_stage",
        "speaker": "mio",
        "text": "（轻声唱着）「……要是夜路太黑，就先借一点月光走吧……」",
        "expr": "sing"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "那是一首制作人没听过的歌。旋律很简单，但是很好听。原本缩着脖子路过的人一个个停住了，端着热饮的人停在原地，连隔壁收摊的推车声都停了。"
      },
      {
        "scene": "audition_stage",
        "speaker": "producer",
        "text": "（好温柔的声音……明明刚刚台下这么吵，可她一开口，所有人都跟着她慢下来了。）"
      },
      {
        "scene": "audition_stage",
        "speaker": "producer",
        "text": "（编曲上那句副歌可以再垫一层弦乐……先让她唱完。）"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "制作人下意识摸进口袋想找笔记下来，指尖碰到冰凉的笔帽又停住了。台上的人抱着谱夹边缘，睫毛垂着，每一句尾音都收得恰到好处的轻柔。"
      },
      {
        "scene": "audition_stage",
        "speaker": "mio",
        "text": "（轻声唱着）「……等天亮了再还，也不迟呀……」",
        "expr": "sing"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "音箱又不合时宜地发出一点细碎的杂音。她甚至没看音箱一眼，只是顺着那句尾音轻轻吸了口气，就顺利的接上了下一句。"
      },
      {
        "scene": "audition_stage",
        "speaker": "producer",
        "text": "（设备出问题，风那么大，她一点都没乱……唱的好认真。）"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "最后一句她的声音就像被收成一缕很细的线，在空气里停了两秒才散开。掌声过了两秒才响起来，周围人都对刚刚的歌唱非常认可。"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "她弯起眼睛笑了，对着台下认认真真鞠了一躬。"
      },
      {
        "scene": "audition_stage",
        "speaker": "mio",
        "text": "「谢谢大家……我叫月城澪。今天来，是想加入音乐社团的。」",
        "expr": "shy"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "就这一句话，没有了。她抱着谱夹转身下台，留下面面相觑又忍不住微笑的观众。台下有人喊「月城同学加油」，她听见了也没回头，只是耳朵尖微微红着，走得更快了一点。"
      },
      {
        "scene": "audition_stage",
        "speaker": "producer",
        "text": "（我叫什么名字来着……不对，现在想这个干嘛。手机……几点了？）"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "我摸出手机，屏幕亮起来：18 点 07 分。而制作人科的编曲作业截止时间，是18 点整。"
      },
      {
        "scene": "audition_stage",
        "speaker": "producer",
        "text": "（……迟到了啊。但我现在反而没有一点慌乱的想法了，满脑子都在回放刚刚的歌曲。）"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "舞台上，学长正踩着凳子去摘那块手写的「音乐社团」牌子，准备收拾社团摊位了。我看看牌子，又看看台侧正低头整理琴包的那个背影，忽然往前迈了一步。"
      },
      {
        "scene": "audition_stage",
        "speaker": "producer",
        "text": "「学长！那张入社申请表，还能给我一张吗？」"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "负责登记的学长从围巾里探出头，看了看我怀里的电脑：「同学，你是哪个科的？」"
      },
      {
        "scene": "audition_stage",
        "speaker": "producer",
        "text": "「我是制作人科的。这张表，让我填一张吧。」"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "我趴在冰凉的报名桌上写名字。写到「入社理由」那一栏，圆珠笔停了一会儿，最后只写了一行字：「我想离刚才那个声音近一点。」"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "交表的时候，台侧那个女生正好背着琴包经过。她看见我胳膊底下的电脑和上面的「制作人科」胸牌，脚步轻轻顿了一下。"
      },
      {
        "scene": "audition_stage",
        "speaker": "mio",
        "text": "「你也是……刚才台下的人吗？」",
        "expr": "smile"
      },
      {
        "scene": "audition_stage",
        "speaker": "producer",
        "text": "「我在最后一排。你唱得特别好听，听了就觉得心里暖和。」"
      },
      {
        "scene": "audition_stage",
        "speaker": "mio",
        "text": "「……谢谢，你也填了入社申请吗，以后我在活动室唱给你听。」",
        "expr": "shy"
      },
      {
        "scene": "audition_stage",
        "speaker": "narrator",
        "text": "她冲我轻轻点了点头，抱着琴包走进傍晚的风里。我站在路灯下看着她走远，手心里那张入社回执被捏得有点发热。"
      },
      {
        "scene": "audition_stage",
        "speaker": "producer",
        "text": "（下周三……第一次社团活动。回去得先把刚才那段旋律记下来，不然又要忘了。）"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "一周后，十二月二十二日，冬至。傍晚六点零五分，我找到了旧艺术楼四层最里面的音乐社团活动室。"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "推门进去，暖气不太足，窗玻璃上蒙着一层薄薄的白雾。屋里已经有两个人——月城澪正蹲在窗台前，把一盆快冻蔫的绿萝往有阳光的角落挪；另一个女生抱着手臂站在电钢琴旁，正用纸巾慢条斯理地擦琴键上的灰。"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「琴键缝里全是灰，上一届的人到底是怎么保养乐器的。」",
        "expr": "plain"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「辛苦了。你看，擦完之后，音色听着都清亮了一点。」",
        "expr": "gentle"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「心理作用罢了。」",
        "expr": "plain"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "屋里还有两位毕业班的前辈，正把装满旧谱子的纸箱往外搬。看见我到齐，一位学长把活动室钥匙和社团印章递过来，笑得有些无奈。"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "学长说：「今天算是把你们都正式交到一起了。我们这一届六月份就毕业，下学期实习招聘根本抽不开身，这半年，社团就交给你们了。」"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "学姐晃了晃手里三张钉在一起的入社表：「学校说了，活动室最多给你们留到学期末评估。今年走完入社手续的新人——一共三个。」"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「……一共三个？我和月城同学，还有……」"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「还有我，桐生茜。」",
        "expr": "calm"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "擦琴键的女生把纸巾丢进垃圾桶，这才抬起眼来。她眉眼生得很精致，带着一种从容又淡淡的傲气，打量我的时候目光冷静得像在审视一张谱面。"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「不用数了，桌上就三份表。算上刚才走掉的前辈，这屋里现在只剩我们三个了。」",
        "expr": "calm"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「三个……」"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「怎么了，嫌人少？我刚才进门时就看了公告板，去年还有九个新人——九个里面八个是冲着前部长那张脸来的，前部长一毕业全跑光，那种热闹留着也没用。」",
        "expr": "tsun"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「可是我真的想唱歌呀。」",
        "expr": "bright"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「……切。就你会替人说话。」",
        "expr": "calm"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "月城澪只是弯了弯眼睛笑，没有跟她争。桐生茜被她看得反而把脸偏开了，轻哼一声，转头去看窗外。"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「先自我介绍，省得站在这儿互相打量。我叫桐生茜，商学院一年级。」",
        "expr": "calm"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「你为什么想入社……」"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「外面的琴房一小时八十块，走廊还吵。这里的琴至少勉强配得上我练声，条件合适罢了。」",
        "expr": "plain"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「只是条件合适？」"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「不然呢？」",
        "expr": "tsun"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「可是她上周来听过两次排练呢。每次都站在后门，听到最后才走。」",
        "expr": "soft"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「月、城、澪！那只是我顺路经过！再说，前部长弹得也就那样，我是替他看看社团有没有白拿经费。」",
        "expr": "shy"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「嗯，顺路。那下周五你也会『顺路』来吗？」",
        "expr": "bright"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「……随你。有琴弹的地方我自然会来，行了吧？」",
        "expr": "sigh"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "制作人在旁边听得忍不住笑，被她一道冷静的眼刀扫过来，赶紧举手投降做自我介绍。"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「我叫……名字在桌上那张表上，你们叫我制作人就行。偶像学院制作人科一年级，学编曲、配器和舞台统筹的。」"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「制作人科的人跑音乐社团做什么？想在我们这儿找免费的歌姬给你当毕设？」",
        "expr": "plain"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「不是！上周四在招新台上，我听了一位女生的清唱。我回去之后把旋律记下来了，那首歌写得真好，唱得也很好……我站在台下的时候就特别想，能不能让这首歌更完善，我想听到那样的歌曲。」"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「口气倒是不小。那说这话的人，编曲作业交了吗？」",
        "expr": "tsun"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「……迟了七分钟。」"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「啊。」",
        "expr": "shy"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「对不起……是不是因为我唱得太久了，害你没赶上交作业？」",
        "expr": "soft"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「不是不是！绝对不是怪你！是我自己站在台下听入迷了，舍不得走。」"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「谢谢你愿意听我把歌唱完。」",
        "expr": "smile"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "月城澪笑了。眉眼弯弯的，像午后难得的太阳一下子照进这间阴冷的旧教室，让人心里跟着一软。我看得愣了半秒，旁边传来桐生茜一声轻轻的冷哼。"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「哼。什么『听入迷了』，制作人科夸人的台词都这么标准吗？我在台下怎么没注意到你还掏本子记了。」",
        "expr": "tsun"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「我是说真的。换气啊，节奏啊，比录音棚里一句句剪出来的还好听。」"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「换气……你也听出来了吗？」",
        "expr": "soft"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「嗯。老师常说，好的歌手的换气也会融入的很自然，那天风很大，设备也不稳，但是完全没有影响听感，好厉害。」"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「那天其实有一点点紧张……风把谱子吹乱了两页，我怕忘记后面的词。」",
        "expr": "shy"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「不过，听你这么一说，忽然觉得那天的风，好像也没那么讨厌。」",
        "expr": "smile"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「……你们两个站在风口聊天不嫌冷吗。」",
        "expr": "sigh"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「制作人，既然你说要把她的歌唱到更大的舞台，光会掏本子可不够。刚才那首副歌的和弦走向，你现在弹得出来吗？」",
        "expr": "tsun"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「能弹个大概！而且我有个想法——如果副歌第二遍把四级和弦换成小六级的话，那句听起来会更好一点。」"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「小六级……」",
        "expr": "bright"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "月城澪眼睛一亮，转身坐回电钢琴前，把那个和弦进行轻轻按了一遍。琴音在安静的教室里荡开，她弹完回头看我，眼睛亮晶晶的。"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「比原来的好听。这一小节好像真的亮起来了。」",
        "expr": "bright"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「……勉强吧。比那种一成不变的流行和弦稍微顺耳一点。」",
        "expr": "soft"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「你刚才头都跟着点了一下吧。」"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「我在看拍子准不准！谁点头了？」",
        "expr": "tsun"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "窗缝里又钻进一阵风，把桌上的三份入社申请表吹落了一地。这次谁也没站着不动：月城澪把散开的纸一张张捡起来理齐，桐生茜不知从哪摸来两块旧磁铁镇纸「啪」地压在桌角，我顺手把漏风的那扇窗扣严实了。"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「对了，离锁门还有二十分钟。刚才那首没写完的歌，我们再唱一次吧？这次茜也一起来。」",
        "expr": "gentle"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「我？我可还没答应要合唱。」",
        "expr": "plain"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「没关系，先听一遍也好。要是哪一段觉得好听，再合进来也可以的。」",
        "expr": "smile"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "电钢琴的琴声又响起来。只有二十分钟的暖场灯、三个人围着的一小方地毯，连空气里都是旧木头被灯光晒暖的味道。月城澪唱得很轻，很柔，很美。"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "第二遍到副歌时，旁边多了一个声音——桐生茜抱着手臂站在那里，下巴还是微微抬着的，可声音放得很低、很稳，恰好垫在月城澪旋律下面的那条低音线上。"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "（……好厉害，声音，好合适。）"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「……看什么看？继续弹你的，后面两小节别断了拍子。」",
        "expr": "tsun"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「嗯！」",
        "expr": "gentle"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "月城澪没拆穿她，只是眼睛弯得更温柔了，手指在琴键上稳稳地往下走。我抓起铅笔，就着昏黄的台灯把刚才那两个声部飞快记在半本旧五线谱上，生怕漏掉任何一个音。"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "锁门铃响的时候，三人是被楼下管理员的钥匙串声赶下楼的。推开门，外面已经飘起了很细的雪粒。"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「先说好，我可不是每周都有空陪你们耗着。除了周三和周五，其他时间看心情。」",
        "expr": "plain"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「嗯，周三周五见。其他时候也随时都欢迎你来。」",
        "expr": "smile"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「我才不会随便来。我是怕你们两个没人管，把社团仅有的这点好东西都练荒废了。」",
        "expr": "tsun"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「好，那就拜托你管着我们啦。」",
        "expr": "bright"
      },
      {
        "scene": "club_room",
        "speaker": "producer",
        "text": "「回去我就把今晚这首的和弦谱整理出来，下周三之前把伴奏前半首写完——。」"
      },
      {
        "scene": "club_room",
        "speaker": "mio",
        "text": "「那我等你的谱子。」",
        "expr": "bright"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「……写得太烂的话，我可是要改谱的。」",
        "expr": "soft"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "路灯下，三个人互道了再见。月城澪撑着伞站在雪粒里朝其他二人挥了挥手；桐生茜先走出几步，又停下来，隔着落雪朝制作人晃了晃手机。"
      },
      {
        "scene": "club_room",
        "speaker": "akane",
        "text": "「别愣在那儿吹冷风了，制作人。谱子写完先发群里一份，我先验货。」",
        "expr": "plain"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "她说完转身走进公交站台的灯光里，背影挺得笔直。我低头看手机屏幕——刚建好的三人群聊，系统默认的名字还叫「月城、桐生和 制作人」。"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "那时我们谁都不知道，这间只剩下三个人的活动室，后来会送两个人站上真正的舞台，也不知道三个人能一起这样排练的日子，其实过得比冬天还快。"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "但就在那晚的雪里，生活似乎真的不一样了"
      },
      {
        "scene": "club_room",
        "speaker": "narrator",
        "text": "那是她们的第一首歌，也是他们三个人的故事的第一页。"
      }
    ]
  }
];

const AGENCY_MAP: Record<string, StoryAgency> = Object.fromEntries(
  STORY_AGENCIES.map((a) => [a.id, a]),
);

const EPISODE_MAP: Record<string, StoryEpisode> = Object.fromEntries(
  STORY_EPISODES.map((e) => [e.id, e]),
);

/** 按添加时间升序排列（同一时间按 id 兜底，保证稳定） */
export function sortByAddedAt<T extends { addedAt: number; id: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id));
}

export function sortAgencies(): StoryAgency[] {
  return sortByAddedAt(STORY_AGENCIES);
}

export function getAgency(id: string): StoryAgency | undefined {
  return AGENCY_MAP[id];
}

export function getEpisode(id: string): StoryEpisode | undefined {
  return EPISODE_MAP[id];
}

export function getStoryCharacter(id: StoryCastId): StoryCharacter {
  return STORY_CHARACTERS[id];
}

/** 某事务所的全部剧集：按期数（添加时间升序）顺延 */
export function episodesForAgency(agencyId: string): StoryEpisode[] {
  return sortByAddedAt(STORY_EPISODES.filter((e) => e.agencyId === agencyId));
}

/** 某偶像的个人剧情：目前 990 的三位旗下偶像均未添加 */
export function episodesForHero(heroId: string): StoryEpisode[] {
  return sortByAddedAt(STORY_EPISODES.filter((e) => e.featuredHeroIds.includes(heroId)));
}

/** 期数（1 起）：在同事务所内按添加时间排序后的序号 */
export function episodeNumber(episode: StoryEpisode): number {
  return episodesForAgency(episode.agencyId).findIndex((e) => e.id === episode.id) + 1;
}

export function formatStoryDate(addedAt: number): string {
  const s = String(addedAt);
  if (!/^\d{8}$/.test(s)) return s;
  return `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6, 8)}`;
}

export function episodeScene(episode: StoryEpisode, sceneId: StorySceneBg): StoryScene {
  return episode.scenes.find((s) => s.id === sceneId) ?? episode.scenes[0];
}

// ───────────────────────── 放映进度（localStorage） ─────────────────────────

export function emptyStoryProgress(): StoryProgress {
  return { version: 1, positions: {}, completed: [], completedEver: [] };
}

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

/** 清洗存储数据：丢弃未知剧集 / 越界位置 / 重复完成项 */
export function normalizeStoryProgress(raw: unknown): StoryProgress {
  const out = emptyStoryProgress();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (r.positions && typeof r.positions === 'object') {
    for (const [id, value] of Object.entries(r.positions as Record<string, unknown>)) {
      const ep = EPISODE_MAP[id];
      if (!ep || typeof value !== 'number' || !Number.isFinite(value)) continue;
      const idx = Math.floor(value);
      if (idx > 0 && idx < ep.lines.length) out.positions[id] = idx;
    }
  }
  if (Array.isArray(r.completed)) {
    const seen = new Set<string>();
    for (const id of r.completed) {
      if (typeof id !== 'string' || !EPISODE_MAP[id] || seen.has(id)) continue;
      seen.add(id);
      out.completed.push(id);
    }
  }
  const everSet = new Set<string>(out.completed);
  if (Array.isArray(r.completedEver)) {
    for (const id of r.completedEver) {
      if (typeof id === 'string' && EPISODE_MAP[id]) everSet.add(id);
    }
  }
  out.completedEver = Array.from(everSet);
  // 已完成剧集不保留中途进度
  for (const id of out.completed) delete out.positions[id];
  return out;
}

export function loadStoryProgress(): StoryProgress {
  if (!storageAvailable()) return emptyStoryProgress();
  try {
    const raw = localStorage.getItem(STORY_STORAGE_KEY);
    if (!raw) return emptyStoryProgress();
    return normalizeStoryProgress(JSON.parse(raw));
  } catch {
    return emptyStoryProgress();
  }
}

export function saveStoryProgress(progress: StoryProgress): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(STORY_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // 存储不可用时静默降级：不影响放映
  }
}

/** 记录看到第 lineIndex 句（0 起）；越界钳制，不在此处标记完成 */
export function recordStoryPosition(
  progress: StoryProgress,
  episode: StoryEpisode,
  lineIndex: number,
): StoryProgress {
  const idx = Math.max(0, Math.min(episode.lines.length - 1, Math.floor(lineIndex)));
  const positions = { ...progress.positions };
  if (idx === 0) delete positions[episode.id];
  else positions[episode.id] = idx;
  // 已看完的剧集重新放映并推进到第 2 句起，即回到「放映中」，不再显示已看完
  const completed = idx > 0 ? progress.completed.filter((id) => id !== episode.id) : progress.completed;
  return { ...progress, positions, completed };
}

export function completeStoryEpisode(progress: StoryProgress, episode: StoryEpisode): StoryProgress {
  const completed = progress.completed.includes(episode.id)
    ? progress.completed
    : [...progress.completed, episode.id];
  const prevEver = progress.completedEver ?? [];
  const completedEver = prevEver.includes(episode.id) ? prevEver : [...prevEver, episode.id];
  const positions = { ...progress.positions };
  delete positions[episode.id];
  return { ...progress, completed, completedEver, positions };
}

export function restartStoryEpisode(progress: StoryProgress, episodeId: string): StoryProgress {
  const positions = { ...progress.positions };
  delete positions[episodeId];
  const completed = progress.completed.filter((id) => id !== episodeId);
  return { ...progress, positions, completed };
}

/**
 * 数据自检（供测试与开发校验）：期数排序、场景连续、台词非空、演员表匹配。
 * 返回问题列表，空数组代表通过。
 */
export function validateStoryData(): string[] {
  const errors: string[] = [];
  for (const ep of STORY_EPISODES) {
    if (!AGENCY_MAP[ep.agencyId]) errors.push(`${ep.id}: 未知事务所 ${ep.agencyId}`);
    if (!ep.lines.length) errors.push(`${ep.id}: 没有台词`);
    const sceneIds = ep.scenes.map((s) => s.id);
    if (new Set(sceneIds).size !== sceneIds.length) errors.push(`${ep.id}: 场景 id 重复`);
    const used = new Set<StorySceneBg>();
    let lastScene = '';
    const seenScenes = new Set<string>();
    for (const line of ep.lines) {
      if (!line.text.trim()) errors.push(`${ep.id}: 存在空白台词`);
      if (line.expr !== undefined) {
        const mioKeys: readonly string[] = MIO_EXPR_KEYS;
        const akaneKeys: readonly string[] = AKANE_EXPR_KEYS;
        if (line.speaker === 'mio' && !mioKeys.includes(line.expr)) {
          errors.push(`${ep.id}: 月城澪台词使用了未知表情差分 ${line.expr}`);
        }
        if (line.speaker === 'akane' && !akaneKeys.includes(line.expr)) {
          errors.push(`${ep.id}: 桐生茜台词使用了未知表情差分 ${line.expr}`);
        }
        if (line.speaker === 'narrator' || line.speaker === 'producer') {
          if (!mioKeys.includes(line.expr) && !akaneKeys.includes(line.expr)) {
            errors.push(`${ep.id}: 旁白/制作人标注了非法表情差分 ${line.expr}`);
          }
        }
      }
      if (!sceneIds.includes(line.scene)) errors.push(`${ep.id}: 台词引用了未知场景 ${line.scene}`);
      if (line.speaker !== 'narrator') {
        if (!ep.cast.includes(line.speaker)) errors.push(`${ep.id}: 说话者 ${line.speaker} 不在演员表`);
        if (!STORY_CHARACTERS[line.speaker]) errors.push(`${ep.id}: 未知角色 ${line.speaker}`);
      }
      used.add(line.scene);
      // 同一场景应连续出现（一幕演完后不再回到上一幕）
      if (line.scene !== lastScene) {
        if (seenScenes.has(line.scene)) errors.push(`${ep.id}: 场景 ${line.scene} 不连续`);
        seenScenes.add(line.scene);
        lastScene = line.scene;
      }
    }
    for (const s of ep.scenes) {
      if (!used.has(s.id)) errors.push(`${ep.id}: 场景 ${s.id} 没有台词`);
    }
    for (const castId of ep.cast) {
      if (!STORY_CHARACTERS[castId]) errors.push(`${ep.id}: 未知演员 ${castId}`);
      else if (castId === 'producer' && STORY_CHARACTERS[castId].hasPortrait) {
        errors.push(`${ep.id}: 制作人应为无立绘角色`);
      }
    }
    for (const agency of STORY_AGENCIES) {
      for (const member of agency.members) {
        if (!/^hero_/.test(member.heroId)) errors.push(`${agency.id}: 偶像 id 格式异常 ${member.heroId}`);
      }
    }
    if (episodeNumber(ep) < 1) errors.push(`${ep.id}: 无法计算期数`);
  }
  return errors;
}
