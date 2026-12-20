export const ruleDetails = {
  wild: ['ジョーカーの代用', '同じ数字の組や階段の不足分を補います。単体では常に最強です。'],
  stairs: ['階段', '同じマークで連続する3枚以上。同じ枚数で最も弱い札を比べます。'],
  stairEffects: ['階段でも数字の効果を発動', '階段に含まれる実札の5・7・8・9・10・J・Qに、オンにした効果を適用します。代用ジョーカーは対象外です。'],
  throughPass: ['スルーパス', 'パスした後、別の人が出したら同じ場でも再び出せます。'],
  revolution: ['革命・革命返し', '同じ数字4枚以上で強さを反転。もう一度出ると元に戻ります。'],
  eightCut: ['8切り', '8だけの出しで場を流します。階段でも数字の効果を発動する設定なら、階段の実札の8でも流れます。'],
  spadeThree: ['スペ3返し', 'ジョーカー単体に♠3単体を出すと、縛りに関係なく流れます。'],
  suitLock: ['スート縛り', '2手続けて同じマークの構成なら、場が流れるまで同じ構成で出します。'],
  foul: ['反則上がり', '通常時の2、革命中の3、ジョーカー、8切り、♠3単体で出し切ると、発生順に下位になります。11バックは判定に含めません。'],
  downfall: ['都落ち', '別の人が最初に有効上がりすると前回の大富豪が退場します。反則上がりの席がさらに下位です。'],
  exchange: ['階級交換', '次戦の開始時に1位と4位は2枚、2位と3位は1枚。下位は強い順に選び、全員の確定後に交換します。'],
  strongestStair: ['最強階段で流す', '現在の最強通常札より上にジョーカーを置いた階段で流れます。'],
  jokerPair: ['ジョーカー2枚で流す', 'ジョーカーだけのペアで流れます。'],
  sixCards: ['シックスカードで流す', '同じ数字4枚とジョーカー2枚で流れます。革命も同時に発動できます。'],
  stairRevolution: ['階段革命', '4枚以上の階段でも革命が起きます。'],
  numberLock: ['数字縛り', '強さ順で1つずつ続く同ランク出しが2手続くと、場が流れるまで次の数字だけ出せます。'],
  strictLock: ['激縛', '2手で数字とマークがともにそろったときだけ両方を縛ります。場流しで解除します。'],
  sandstorm: ['砂嵐', '実札の3を3枚出して流します。同ランク3枚の場には強さ・縛りを無視して重ねられます。'],
  fourStop: ['4止め', '8切り直後に進行順で実札の4を1枚出せます。場を流し、止めた人が先手です。'],
  fiveSkip: ['5スキップ', '実札の5の枚数だけ、次に出番がある席を飛ばします。'],
  sevenPass: ['7渡し', '実札の7の枚数分まで選んで次の残存者へ渡します。手札が0枚なら有効上がりです。'],
  nineReverse: ['9リバース', '実札の9で手番の進む方向を反転し、ゲーム終了まで続きます。'],
  tenDiscard: ['10捨て', '実札の10の枚数分まで選んで捨てます。手札が0枚なら有効上がりです。'],
  jackBack: ['11バック', '実札のJで場流しまで強さが一時反転。革命と重なる間は通常の強さ順です。'],
  queenBomb: ['12ボンバー', '実札のQの枚数分だけ数字を指定し、自分を含む全員がその札をすべて捨てます。同時に上がった場合は進行順で決めます。'],
} as const;

export type RuleKey = keyof typeof ruleDetails;
export type Rules = Record<RuleKey, boolean> & { jokers: 0 | 1 | 2 };
export type Preset = 'basic' | 'federation';
export type Settings = { preset: Preset | 'custom'; base: Preset; rules: Rules };
export const ruleKeys = Object.keys(ruleDetails) as RuleKey[];
export const presetNames = { basic: '基本', federation: '連盟4人制ベース', custom: 'カスタム' } satisfies Record<Settings['preset'], string>;
const basicEnabled = new Set<RuleKey>(['wild', 'revolution', 'eightCut', 'queenBomb']);
const federationEnabled = new Set<RuleKey>([
  ...basicEnabled, 'stairs', 'spadeThree', 'suitLock', 'foul', 'downfall', 'exchange',
  'strongestStair', 'jokerPair', 'sixCards', 'fiveSkip', 'sevenPass', 'nineReverse',
  'tenDiscard', 'jackBack',
]);

export function presetRules(preset: Preset): Rules {
  const enabled = preset === 'basic' ? basicEnabled : federationEnabled;
  return {
    ...Object.fromEntries(ruleKeys.map(key => [key, enabled.has(key)])) as Record<RuleKey, boolean>,
    jokers: preset === 'basic' ? 1 : 2,
  };
}

export function defaultSettings(): Settings {
  return { preset: 'basic', base: 'basic', rules: presetRules('basic') };
}

export function disabledRules(rules: Rules): Partial<Record<RuleKey, string>> {
  const reason: Partial<Record<RuleKey, string>> = {};
  if (rules.jokers === 0) {
    for (const key of ['wild', 'spadeThree', 'strongestStair'] as const) reason[key] = 'ジョーカーが1枚以上必要です。';
  }
  if (!rules.stairs || !rules.wild) reason.strongestStair ??= '階段とジョーカーの代用が必要です。';
  if (rules.jokers < 2) {
    reason.jokerPair = 'ジョーカーが2枚必要です。';
    reason.sixCards = 'ジョーカーが2枚必要です。';
  } else if (!rules.wild) {
    reason.sixCards = 'ジョーカーの代用が必要です。';
  }
  if (!rules.stairs || !rules.revolution) reason.stairRevolution = '階段と革命が必要です。';
  if (!rules.stairs) reason.stairEffects = '階段が必要です。';
  if (!rules.suitLock || !rules.numberLock) reason.strictLock = 'スート縛りと数字縛りが必要です。';
  if (!rules.eightCut) reason.fourStop = '8切りが必要です。';
  return reason;
}

export function normalizeRules(source: Rules): Rules {
  const rules = { ...source };
  for (const key of ruleKeys) {
    if (disabledRules(rules)[key]) rules[key] = false;
  }
  return rules;
}
