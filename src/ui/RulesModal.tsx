import { useEffect, useState } from 'react';
import { TERM_LABELS, glossaryDesc, glossaryForMode } from '../game/keywords';

export function RulesModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const [tab, setTab] = useState<'duel' | 'tour'>('duel');

  useEffect(() => {
    if (!open) setTab('duel');
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="规则速览"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal rules-modal">
        <header className="modal__head">
          <div>
            <span className="eyebrow">
              {tab === 'duel' ? 'RULE BOOK · v1.0 摘要 · M2 卡池' : 'TOUR BOOK · v1.1 摘要 · 巡演模式'}
            </span>
            <h2>{tab === 'duel' ? '共演规则速览' : '巡演规则速览'}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭规则">
            ✕
          </button>
        </header>

        <div className="rules-tabs" role="tablist" aria-label="规则模式切换">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'duel'}
            className={`rules-tab ${tab === 'duel' ? 'is-active' : ''}`}
            onClick={() => setTab('duel')}
          >
            共演 · DUEL
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tour'}
            className={`rules-tab ${tab === 'tour' ? 'is-active' : ''}`}
            onClick={() => setTab('tour')}
          >
            ✦ 巡演 · TOUR
          </button>
        </div>

        {tab === 'tour' && (
          <div className="rules-body">
            <section>
              <h3>巡演结构与基础规则</h3>
              <ul>
                <li>单人 PVE 爬塔：选择 Center 与已解锁的巡演等级出发，连续挑战 <b>3 幕 × 7 日</b>日程；气场初始 8000，<b>跨战斗保留</b>，归 0 即中止。</li>
                <li>每局开场（第 1 幕）及每次进入下一幕时，从已解锁企划案池随机 3 个（不重复已选）<b>三选一</b>；击败 Boss 后回复 1000 气场进入下一幕。</li>
                <li>战斗内与共演同战场：4 角色位、4 节目位、1 场地格 + 后台格、攻守表示、休止、聚光、速演、交接、谢幕、喝彩标记、每回合 1 次常规登场与英雄技能（无费用）。</li>
                <li>巡演差异：即兴法术结算后进<b>弃牌堆</b>（非后台）；被破坏的角色进弃牌堆并触发谢幕；后台只由交接 / 效果送入且<b>不洗回牌库</b>；起手 4 张 + 第 1 回合抽 1（共 5 张），每场战斗开局可调度 1 次。</li>
                <li><b>关键词与状态（巡演）</b>：速演、迷人、快闪、聚光、交接、谢幕、持续、{TERM_LABELS.marks}、{TERM_LABELS.mood}、破防、虚弱、事故牌等完整描述见下方「关键词与标记（巡演）」；与共演不同之处以该节为准。</li>
                <li><b>回合结束弃牌</b>：你的回合结束时弃掉全部手牌（事故牌先结算回合结束惩罚，再随其余手牌弃掉）；下回合开始抽 5 张。回合结束效果抽到的牌保留至下回合开始。</li>
                <li>手牌上限 9：抽到 / 加入手牌的第 10 张直接进弃牌堆（含回合开始抽 5 张时的溢出）；牌库与弃牌堆皆空时每次抽牌受「哑火」500、1000、1500……</li>
              </ul>
            </section>

            <section>
              <h3>演出类型与三属性</h3>
              <ul>
                <li>每张巡演面都有 <b>声乐 Vo / 舞蹈 Da / 表现 Vi</b>（事故牌与衍生 Token 除外）；角色牌另有独立舞台能力 / 舞台经验。</li>
                <li>三属性上限 12（持有道具<b>上限练习器材</b>时提升到 18），全局生效：<b>声乐</b> 每 1 点使你所有打出角色的舞台能力与舞台经验 +100 / <b>舞蹈</b> 每 1 点使气场上限 +200（提升时同步回复等量气场）/ <b>表现</b> 每 1 点使星屑获得数量 +5%。</li>
                <li><b>构筑分类：</b>道具 / 特调 / 企划案按构筑分为<b>专属 / 桃 / 橙 / 苍 / 堇 / 通用</b>六类；选择偶像后，本局只会随机到该偶像的专属、同色与通用条目（图鉴中可查看每项分类）。</li>
                <li>初始牌组 10 张：<b>舞台新手小春</b> ×3、<b>幕后staff凛</b> ×3、<b>彩排时间</b> ×2，以及所选 Center 的两张不同角色专属非 KEY 卡。</li>
                <li>一卡两面：共演面与巡演面共享卡名 / 颜色 / 稀有度 / 卡池归属，但效果与数值各自独立；图鉴与详情可翻面只读对照。</li>
              </ul>
            </section>

            <section>
              <h3>关键词与标记（巡演）</h3>
              <div className="rules-chips">
                {glossaryForMode('tour').map((item) => (
                  <span key={item.id}>
                    <b>{item.label}</b> {glossaryDesc(item, 'tour')}
                  </span>
                ))}
              </div>
              <ul>
                <li>伤害顺序：先应用{TERM_LABELS.mood}，再应用破防；计算后四舍五入到整数。</li>
              </ul>
            </section>

            <section>
              <h3>敌方意图与迎击判定</h3>
              <ul>
                <li>敌方每回合按意图循环行动（<b>压力 / 干扰 / 蓄势 / 特殊</b>），意图及数值公开可见；「气势」每层使此后每次压力 +500。</li>
                <li>压力由你依次选择己方角色<b>迎击</b>：场上聚光角色必须优先迎击（多段压力分别选择，同一角色可连续迎击）。</li>
                <li><b>守备表示</b>比舞台经验：X ≤ 舞台经验 → 挡下无事；X ＞ 舞台经验 → 角色被战斗破坏（进入弃牌堆），<b>不扣气场</b>。</li>
                <li><b>攻击表示</b>比舞台能力：X ≤ 舞台能力 → 弹开无事（<b>不反伤敌方</b>）；X ＞ 舞台能力 → 角色被破坏，差值 X − 舞台能力扣气场。场上无角色则直接扣气场。</li>
                <li>迎击破坏立即结算谢幕；气场归 0 立即失败且中止后续段数。敌方行动中不可插入卡牌、英雄技能或特调。</li>
              </ul>
            </section>

            <section>
              <h3>Boss 安可 / 事故牌</h3>
              <ul>
                <li>Boss 声势首次 ≤ 50% 时立即进入<b>安可阶段</b>：清除自身破防 / 虚弱并切换为更强的安可意图循环。</li>
                <li>事故牌不可打出且占手牌位，战斗结束自动清除（事件永久的除外）：<b>怯场</b> 无额外惩罚；<b>走音</b> 回合结束失去 200 气场；<b>冷场</b> 回合结束敌方 +1 层气势；<b>失误</b> 回合结束敌方回复 300 声势。</li>
              </ul>
            </section>

            <section>
              <h3>日程表节点</h3>
              <ul>
                <li>第 1 列为演出、第 7 列为 Boss；第 2–5 列混合排练 / 外景 / 加演 / 可选演出 / 事务所 / 物资；第 6 列至少 1 个休整。每幕至少 2 排练、1 加演、1 外景，共 3–4 场战斗（全程 9–12 场）。</li>
                <li><b>演出</b>：星屑 12–18、粉丝 +10、卡牌三选一；<b>加演</b>：星屑 25–30、粉丝 +25、演出道具 ×1、高稀有度卡牌三选一；<b>Boss</b>：星屑 40–50、粉丝 +50、稀有牌三选一。</li>
                <li><b>排练</b>：属性 +2，选当前最高项额外回复 200 气场；SP 排练（约 15%）+3 并二选一拿 1 张同演出类型的牌。</li>
                <li><b>休整</b>：回复最大气场 30% / 精进升级 1 张牌 / 直接离开；<b>事务所</b>：买牌、道具、特调，删牌、精进、整理台本；<b>外景</b>：随机事件 2–3 选 1；<b>物资</b>：道具 + 星屑。</li>
              </ul>
            </section>

            <section>
              <h3>档案 / 难度 / 终场评分</h3>
              <ul>
                <li>巡演档案 5 档（见习 → 新人 → 巡演者 → 明星 → 传说）<b>只解锁内容与难度</b>，不提供任何永久数值成长；胜败与中止都结算并推进条件。</li>
                <li>难度 0–5 累加：① 敌人声势 +10% ② 星屑获取 -20% ③ 卡牌奖励改为二选一 ④ 休整回复 20% ⑤ Boss 强化（压力 +500 / 事故牌 +1）。</li>
                <li>终场评分 = 粉丝 + 三属性之和 × 30 + ⌊剩余气场 ÷ 100⌋ × 2；评级 S ≥ 950 / A ≥ 750 / B ≥ 550 / C 其余。</li>
              </ul>
            </section>
          </div>
        )}

        {tab === 'duel' && <div className="rules-body">
          <section>
            <h3>目标与卡组</h3>
            <ul>
              <li>英雄初始 <b>气场 8000</b>；气场归 0 即「熄灯」，对方获胜。角色的攻击数值为<b>舞台能力</b>，守备数值为<b>舞台经验</b>，与气场均采用百 / 千制。</li>
              <li>卡组 40 张；同名最多 3 张，<b>KEY / 主役</b> 最多 1 张。</li>
              <li>可构筑卡池 = <b>中立白牌</b> + <b>本颜色通用牌</b> + <b>本角色专属牌</b>；同色其他偶像只共享「颜色通用」部分，专属卡只有本人能用。</li>
              <li>曲库抽空后，每次抽牌改为受到「哑火」伤害 500、1000、1500……（递增）。</li>
              <li>手牌上限 9 张；达到 9 张时，后续抽牌 / 加入手牌的卡直接进后台。</li>
            </ul>
          </section>

          <section>
            <h3>回合与登场（没有费用）</h3>
            <ul>
              <li>回合开始：重置常规登场额度、英雄技能与每回合 1 次的计数，然后抽 1 张（先手首回合不抽）。</li>
              <li>卡牌不印费用，也没有费用池 / 行动点；<b>每回合只有 1 次常规登场限制</b>。</li>
              <li>「交接 N」登场计入常规登场；Token、替身、英雄技能等<b>特殊登场</b>不占常规登场额度。</li>
              <li>即兴法术直接从手牌发动，结算后进后台，不占格；法术不设全局张数上限，单卡可自写「每回合 1 次 / 每局限 1 次」。</li>
              <li>4 个法术位只放常驻法术「节目」；双方各有 1 个专用场地格，自己的新场地替换自己的旧场地。</li>
              <li>英雄技能每回合 1 次，无费用；攻击与切换表示形式也不耗任何资源。</li>
            </ul>
          </section>

          <section>
            <h3>表示形式与战斗结算（攻 / 守式）</h3>
            <ul>
              <li>角色以<b>攻击表示</b>或<b>守备表示</b>登场；守备表示不能攻击，用<b>舞台经验</b>承受攻击。</li>
              <li>刚登场的角色处于<b>休止</b>（不能攻击、不能切换表示），直到你的下回合开始；「速演」可无视休止，但<b>速演</b>角色在登场当回合只能攻击敌方单位或切换表示形式，<b>不能直接攻击敌方英雄</b>，之后的回合恢复正常。</li>
              <li>每名角色每回合可攻击 1 次、切换表示 1 次；<b>已攻击过的角色本回合不能切换</b>。守备 → 攻击后可以立即攻击。</li>
              <li>攻击表示角色也可主动切换为守备表示；切换过的角色当回合不能再切回。</li>
            </ul>
            <div className="table-wrap">
              <table className="rules-table">
                <thead>
                  <tr>
                    <th>攻击对象</th>
                    <th>比较</th>
                    <th>结果</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>攻击表示角色</td>
                    <td>攻方舞台能力 vs 目标舞台能力</td>
                    <td>攻方高时破坏目标并对其英雄造成差值（攻方舞台能力 − 目标舞台能力）战斗伤害；攻方低时攻方被破坏且其英雄受差值伤害；相等则双方相杀破坏</td>
                  </tr>
                  <tr>
                    <td>守备表示角色</td>
                    <td>攻方舞台能力 vs 目标舞台经验</td>
                    <td>攻方高时破坏目标（拥有「破防」或「清透」时对其英雄造成差值战斗伤害，两者兼有只扣一次）；攻方低时攻方不被破坏但受差值伤害；相等无事</td>
                  </tr>
                  <tr>
                    <td>敌方英雄</td>
                    <td>攻方舞台能力</td>
                    <td>受到等同舞台能力的战斗伤害；对方场上有「聚光」角色时不能直接攻击英雄</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h3>关键词与标记</h3>
            <div className="rules-chips">
              {glossaryForMode('duel').map((item) => (
                <span key={item.id}>
                  <b>{item.label}</b> {glossaryDesc(item, 'duel')}
                </span>
              ))}
            </div>
          </section>

          <section>
            <h3>开局调度</h3>
            <ul>
              <li>每局开始时<b>随机决定先后手</b>（再演一场会重新随机）；大厅中的两个席位只是玩家 1 / 玩家 2，不预设先后手。</li>
              <li>先手起手 4 张（首回合不抽），后手起手 5 张（首回合正常抽 1）。</li>
              <li>双方各 1 次调度机会（任意张手牌洗回牌库并重抽等量）；之后后手额外再获得 1 次调度机会。</li>
            </ul>
          </section>
        </div>}

        <footer className="modal__foot">
          <span className="muted">
            {tab === 'duel'
              ? '共演 · 175 张卡池（63 中立 + 71 颜色通用 + 41 角色专属）'
              : '巡演 · 175 张巡演面 · 3 幕 × 7 日 · 5 档档案'}
          </span>
          <button type="button" className="primary-btn" onClick={onClose}>
            明白了
          </button>
        </footer>
      </div>
    </div>
  );
}
