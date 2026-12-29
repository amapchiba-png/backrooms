export type ItemTypeId =
  | 'almond_water'
  | 'battery'
  | 'battery_case'
  | 'plush_light'
  | 'light_case'
  | 'mini_container'
  | 'mini_container_3'
  | 'juice'
  | 'juice_medium'
  | 'juice_small'
  | 'energy_bar'
  | 'small_bag'
  | 'large_bag'
  | 'axolotl_plush'
  | 'dog_plush'
  | 'cat_plush'
  | 'turtle_plush'
  | 'dolphin_plush'
  | 'lion_plush'
  | 'crocodile_plush'
  | 'bird_plush'
  | 'otter_plush'
  | 'letter'
  | 'cloth'
  | 'needle'
  | 'sewing_kit'
  | 'transceiver'
  | 'group_transceiver'
  | 'pen'
  | 'eraser'
  | 'pencil_case'
  | 'paper'
  | 'medkit'
  | 'entity_dish'
  | 'dish_bacteria_pasta'
  | 'dish_hound_grill'
  | 'dish_skin_stealer_steak'
  | 'dish_smiler_curry'
  | 'dish_partygoer_cake'
  | 'dish_deathmoth_chips'
  | 'dish_clump_stew'
  | 'dish_wretch_ramen';

export type ItemCategory = 'consumable' | 'battery' | 'bag' | 'helper' | 'plush' | 'material';

export interface ItemDefinition {
  id: ItemTypeId;
  name: string;
  shortName: string;
  width: number;
  height: number;
  category: ItemCategory;
  description: string;
  cranePrize: boolean;
  craneWeight: number;
  accentColor: string;
  bgColor: string;
  twoHanded?: boolean;
  shopPrice?: number;
  batteriesRequired?: number;
  motorDurationSeconds?: number;
  clothCost?: number;
  effects?: {
    sanity?: number;
    stamina?: number;
    speedBoost?: number;
    speedDuration?: number;
    isJuice?: boolean;
    rechargeFlashlight?: boolean;
    isBatteryCase?: boolean;
    isPlushLight?: boolean;
    isLightCase?: boolean;
    isMiniContainer?: boolean;
    isMiniContainer3?: boolean;
    isPencilCase?: boolean;
    unlockSmallBag?: boolean;
    unlockLargeBag?: boolean;
    preventDeathInMainHand?: boolean;
    turtleSaveChance?: number;
    dogStaminaPlush?: boolean;
    catSpeedPlush?: boolean;
    dolphinSwimPlush?: boolean;
    lionAttackPlush?: boolean;
    crocodileDevourPlush?: boolean;
    birdMailPlush?: boolean;
    otterFetchPlush?: boolean;
    isLetter?: boolean;
    sewingCraft?: boolean;
    commsMode?: 'direct' | 'group';
    wallPen?: boolean;
    wallEraser?: boolean;
    wallPaper?: boolean;
    isMedkit?: boolean;
    isEntityDish?: boolean;
    invincibleSeconds?: number;
    rechargeFlashlightFull?: boolean;
    bonusCoins?: number;
    jumpBoostDuration?: number;
    sanityShieldDuration?: number;
    reviveSelfIfDowned?: boolean;
  };
}

export const ITEM_DEFINITIONS: Record<ItemTypeId, ItemDefinition> = {
  almond_water: {
    id: 'almond_water',
    name: 'アーモンドウォーター',
    shortName: 'アーモンド水',
    width: 4,
    height: 7,
    category: 'consumable',
    description: '正気度を大きく回復する定番の飲料（サイズ 4×7）。',
    cranePrize: true,
    craneWeight: 18,
    accentColor: '#7dd3fc',
    bgColor: '#13324a',
    shopPrice: 2,
    effects: {
      sanity: 55,
    },
  },
  battery: {
    id: 'battery',
    name: '電池',
    shortName: '電池',
    width: 1,
    height: 2,
    category: 'battery',
    description: '使用すると「懐中電灯に使う」か「ぬいぐるみに使う」を選べる！電池ケースに20個まで収納可。',
    cranePrize: true,
    craneWeight: 22,
    accentColor: '#facc15',
    bgColor: '#3f3512',
    shopPrice: 1,
    effects: {
      rechargeFlashlight: true,
    },
  },
  battery_case: {
    id: 'battery_case',
    name: '電池ケース',
    shortName: '電池ケース',
    width: 4,
    height: 10,
    category: 'helper',
    description: '電池を最大40個までまとめてしまっておける専用ケース（サイズ 4×10）。',
    cranePrize: true,
    craneWeight: 8,
    accentColor: '#eab308',
    bgColor: '#362c0d',
    shopPrice: 4,
    effects: {
      isBatteryCase: true,
    },
  },
  plush_light: {
    id: 'plush_light',
    name: 'ライト',
    shortName: 'ライト',
    width: 2,
    height: 2,
    category: 'helper',
    description: 'カバン整理でぬいぐるみにドラッグ＆ドロップすると装着！ぬいぐるみを持ったまま懐中電灯が使えるようになる（サイズ 2×2）。',
    cranePrize: true,
    craneWeight: 12,
    accentColor: '#fde047',
    bgColor: '#423811',
    shopPrice: 2,
    effects: {
      isPlushLight: true,
    },
  },
  light_case: {
    id: 'light_case',
    name: 'ライトケース',
    shortName: 'ライトケース',
    width: 4,
    height: 10,
    category: 'helper',
    description: 'ぬいぐるみ用ライトを最大40個までまとめてしまっておける専用ケース（サイズ 4×10）。',
    cranePrize: true,
    craneWeight: 8,
    accentColor: '#38bdf8',
    bgColor: '#0c2d48',
    shopPrice: 4,
    effects: {
      isLightCase: true,
    },
  },
  mini_container: {
    id: 'mini_container',
    name: '入れ物',
    shortName: '入れ物',
    width: 5,
    height: 10,
    category: 'helper',
    description: 'どんなアイテムでも合計20個まで入れられる万能入れ物！使用すると在庫付きアイコンから選んでそのまま使える（サイズ 5×10）。',
    cranePrize: true,
    craneWeight: 8,
    accentColor: '#2dd4bf',
    bgColor: '#113a36',
    shopPrice: 5,
    effects: {
      isMiniContainer: true,
    },
  },
  mini_container_3: {
    id: 'mini_container_3',
    name: '入れ物',
    shortName: '入れ物',
    width: 5,
    height: 10,
    category: 'helper',
    description: 'どんなアイテムでも合計20個まで入れられる万能入れ物（サイズ 5×10）。',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#2dd4bf',
    bgColor: '#113a36',
    effects: {
      isMiniContainer: true,
    },
  },
  juice: {
    id: 'juice',
    name: 'オレンジジュース（大）',
    shortName: 'オレンジ大',
    width: 5,
    height: 8,
    category: 'consumable',
    description: 'レアな大容量オレンジジュース（サイズ 5×8）。50秒間、移動速度を大幅に増やしスタミナが無限になる！',
    cranePrize: true,
    craneWeight: 4,
    accentColor: '#fb923c',
    bgColor: '#472512',
    shopPrice: 4,
    effects: {
      speedBoost: 0.45,
      speedDuration: 50,
      isJuice: true,
    },
  },
  juice_medium: {
    id: 'juice_medium',
    name: 'シャインマスカットジュース（中）',
    shortName: 'マスカット中',
    width: 4,
    height: 6,
    category: 'consumable',
    description: '少しだけ見つかるシャインマスカットジュース（サイズ 4×6）。20秒間、移動速度を増やしスタミナが無限になる！',
    cranePrize: true,
    craneWeight: 12,
    accentColor: '#86efac',
    bgColor: '#143824',
    shopPrice: 2,
    effects: {
      speedBoost: 0.4,
      speedDuration: 20,
      isJuice: true,
    },
  },
  juice_small: {
    id: 'juice_small',
    name: 'リンゴジュース（小）',
    shortName: 'リンゴ小',
    width: 3,
    height: 4,
    category: 'consumable',
    description: 'よく見つかる携帯リンゴジュース（サイズ 3×4）。10秒間、移動速度を増やしスタミナが無限になる！',
    cranePrize: true,
    craneWeight: 28,
    accentColor: '#f87171',
    bgColor: '#4a1b1b',
    shopPrice: 1,
    effects: {
      speedBoost: 0.35,
      speedDuration: 10,
      isJuice: true,
    },
  },
  energy_bar: {
    id: 'energy_bar',
    name: 'エネルギーバー',
    shortName: 'エネバー',
    width: 3,
    height: 5,
    category: 'consumable',
    description: '高カロリー行動食。プレイヤーのスタミナを大きく回復する（サイズ 3×5）。',
    cranePrize: true,
    craneWeight: 16,
    accentColor: '#f43f5e',
    bgColor: '#451422',
    shopPrice: 2,
    effects: {
      stamina: 85,
    },
  },
  small_bag: {
    id: 'small_bag',
    name: '小さいカバン',
    shortName: '小カバン',
    width: 4,
    height: 4,
    category: 'bag',
    description: '使用すると25×25の区切られたサブポケット（小さいカバン）が解放される（最大5つ）。',
    cranePrize: true,
    craneWeight: 8,
    accentColor: '#a78bfa',
    bgColor: '#2c1f4a',
    twoHanded: true,
    shopPrice: 5,
    effects: {
      unlockSmallBag: true,
    },
  },
  large_bag: {
    id: 'large_bag',
    name: '大きいカバン',
    shortName: '大カバン',
    width: 6,
    height: 6,
    category: 'bag',
    description: '使用すると50×50の区切られた特大サブポケット（大きいカバン）が解放される（最大3つ）。',
    cranePrize: true,
    craneWeight: 5,
    accentColor: '#34d399',
    bgColor: '#0f3829',
    twoHanded: true,
    shopPrice: 12,
    effects: {
      unlockLargeBag: true,
    },
  },
  axolotl_plush: {
    id: 'axolotl_plush',
    name: 'ウーパールーパーのぬいぐるみ',
    shortName: 'ウーパー',
    width: 5,
    height: 5,
    category: 'plush',
    description: 'メインハンドに持つと効果発揮。敵に捕まった時、1回だけ死亡を免れる！',
    cranePrize: true,
    craneWeight: 8,
    accentColor: '#f472b6',
    bgColor: '#4a1b34',
    twoHanded: true,
    shopPrice: 6,
    clothCost: 3,
    effects: {
      preventDeathInMainHand: true,
    },
  },
  dog_plush: {
    id: 'dog_plush',
    name: '犬のぬいぐるみ',
    shortName: '犬ぬい',
    width: 5,
    height: 5,
    category: 'plush',
    description: 'ふわふわ可愛い柴犬ぬい。手に持つとスタミナ回復が大幅に増え、使用でスタミナ全回復！',
    cranePrize: true,
    craneWeight: 9,
    accentColor: '#fbbf24',
    bgColor: '#452b12',
    twoHanded: true,
    shopPrice: 4,
    clothCost: 2,
    effects: {
      dogStaminaPlush: true,
    },
  },
  cat_plush: {
    id: 'cat_plush',
    name: '猫のぬいぐるみ',
    shortName: '猫ぬい',
    width: 5,
    height: 5,
    category: 'plush',
    description: 'ぷにぷに可愛い猫ぬい。手に持つと移動速度が大きく増えるが、スタミナが減りやすくなる！',
    cranePrize: true,
    craneWeight: 9,
    accentColor: '#f9a8d4',
    bgColor: '#3d1d38',
    twoHanded: true,
    shopPrice: 4,
    clothCost: 2,
    effects: {
      catSpeedPlush: true,
    },
  },
  turtle_plush: {
    id: 'turtle_plush',
    name: '亀のぬいぐるみ',
    shortName: '亀ぬい',
    width: 5,
    height: 5,
    category: 'plush',
    description: 'まんまる可愛い亀ぬい。手に持つと敵に捕まった時40%の確率で死亡を免れる（1回使うとなくなる）。',
    cranePrize: true,
    craneWeight: 8,
    accentColor: '#4ade80',
    bgColor: '#143b24',
    twoHanded: true,
    shopPrice: 5,
    clothCost: 3,
    effects: {
      turtleSaveChance: 0.4,
    },
  },
  dolphin_plush: {
    id: 'dolphin_plush',
    name: 'イルカのぬいぐるみ',
    shortName: 'イルカぬい',
    width: 5,
    height: 5,
    category: 'plush',
    description: '水中（Level 7 / 37 / 66等）でも速く移動できる！モーター用に電池2つ必須（1回30分使用可）。',
    cranePrize: true,
    craneWeight: 7,
    accentColor: '#38bdf8',
    bgColor: '#0e344c',
    twoHanded: true,
    shopPrice: 6,
    batteriesRequired: 2,
    motorDurationSeconds: 1800,
    clothCost: 4,
    effects: {
      dolphinSwimPlush: true,
    },
  },
  lion_plush: {
    id: 'lion_plush',
    name: 'ライオンのぬいぐるみ',
    shortName: 'ライオンぬい',
    width: 5,
    height: 5,
    category: 'plush',
    description: '使用すると近くの敵を攻撃して速度を下げる！電池3つ必須（1回20分使用可）。',
    cranePrize: true,
    craneWeight: 6,
    accentColor: '#f59e0b',
    bgColor: '#4a260b',
    twoHanded: true,
    shopPrice: 7,
    batteriesRequired: 3,
    motorDurationSeconds: 1200,
    clothCost: 5,
    effects: {
      lionAttackPlush: true,
    },
  },
  crocodile_plush: {
    id: 'crocodile_plush',
    name: 'ワニのぬいぐるみ',
    shortName: 'ワニぬい',
    width: 5,
    height: 5,
    category: 'plush',
    description: '使用すると近くの敵を丸ごと捕食する最強ぬい！電池4つ必須（1回15分使用可）。',
    cranePrize: true,
    craneWeight: 5,
    accentColor: '#22c55e',
    bgColor: '#0f361e',
    twoHanded: true,
    shopPrice: 9,
    batteriesRequired: 4,
    motorDurationSeconds: 900,
    clothCost: 6,
    effects: {
      crocodileDevourPlush: true,
    },
  },
  bird_plush: {
    id: 'bird_plush',
    name: '鳥のぬいぐるみ',
    shortName: '鳥ぬい',
    width: 5,
    height: 5,
    category: 'plush',
    description: '手紙を相手へ届けてくれる可愛い青い鳥ぬい！電池6つ必須（1回30分使用可）。同階層4秒・1階層ごとに10秒で到着。',
    cranePrize: true,
    craneWeight: 7,
    accentColor: '#60a5fa',
    bgColor: '#132d4f',
    twoHanded: true,
    shopPrice: 7,
    batteriesRequired: 6,
    motorDurationSeconds: 1800,
    clothCost: 5,
    effects: {
      birdMailPlush: true,
    },
  },
  otter_plush: {
    id: 'otter_plush',
    name: 'カワウソのぬいぐるみ',
    shortName: 'カワウソぬい',
    width: 5,
    height: 5,
    category: 'plush',
    description: '電池4つを入れて動かすと、30秒後にジュース（小）・ジュース（大）を最大3つまで持ってきてくれる！',
    cranePrize: true,
    craneWeight: 6,
    accentColor: '#d97706',
    bgColor: '#42260d',
    twoHanded: true,
    shopPrice: 10,
    batteriesRequired: 4,
    motorDurationSeconds: 30,
    clothCost: 5,
    effects: {
      otterFetchPlush: true,
    },
  },
  letter: {
    id: 'letter',
    name: '手紙',
    shortName: '手紙',
    width: 2,
    height: 3,
    category: 'helper',
    description: '紙とペンで書いた鳥のぬいぐるみ用の手紙。鳥のぬいぐるみを使うと相手へ届けられる！',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#fde68a',
    bgColor: '#423314',
    effects: {
      isLetter: true,
    },
  },
  cloth: {
    id: 'cloth',
    name: '布',
    shortName: '布',
    width: 4,
    height: 4,
    category: 'material',
    description: 'ぬいぐるみの材料（サイズ 4×4）。裁縫セットと針があれば、布の数に応じて通常(5×5)や小さいぬいぐるみ(2×2)を作れる！',
    cranePrize: true,
    craneWeight: 14,
    accentColor: '#fbcfe8',
    bgColor: '#452336',
    shopPrice: 1,
  },
  needle: {
    id: 'needle',
    name: '針',
    shortName: '針',
    width: 1,
    height: 2,
    category: 'material',
    description: 'ぬいぐるみを縫うための針（サイズ 1×2）。布と裁縫セットと一緒に使用する。',
    cranePrize: true,
    craneWeight: 12,
    accentColor: '#cbd5e1',
    bgColor: '#27303f',
    shopPrice: 1,
  },
  sewing_kit: {
    id: 'sewing_kit',
    name: '裁縫セット',
    shortName: '裁縫セット',
    width: 4,
    height: 6,
    category: 'helper',
    description: '整理画面で使用するとメインカバンの下に裁縫画面が開く！布と針を入れてぬいぐるみを作れる（針は20%で折れる）。',
    cranePrize: true,
    craneWeight: 8,
    accentColor: '#f472b6',
    bgColor: '#3f1730',
    shopPrice: 3,
    effects: {
      sewingCraft: true,
    },
  },
  transceiver: {
    id: 'transceiver',
    name: 'トランシーバー',
    shortName: '無線機',
    width: 3,
    height: 5,
    category: 'helper',
    description: 'メインハンドで使用可能。連絡したい相手の名前を打って連絡ボタンを押すと通信できる。',
    cranePrize: true,
    craneWeight: 10,
    accentColor: '#4ade80',
    bgColor: '#143b24',
    effects: {
      commsMode: 'direct',
    },
  },
  group_transceiver: {
    id: 'group_transceiver',
    name: 'トランシーバー（グループ）',
    shortName: 'グループ無線',
    width: 3,
    height: 5,
    category: 'helper',
    description: 'メインハンドで使用可能。グループ名を打って連絡を押すとそのグループ全員と通信できる。',
    cranePrize: true,
    craneWeight: 10,
    accentColor: '#2dd4bf',
    bgColor: '#133a38',
    effects: {
      commsMode: 'group',
    },
  },
  pen: {
    id: 'pen',
    name: 'ペン',
    shortName: 'ペン',
    width: 1,
    height: 4,
    category: 'helper',
    description: 'メインハンドで使用可能。目の前の壁に好きな文字・目印を書き残せる。',
    cranePrize: true,
    craneWeight: 12,
    accentColor: '#e2e8f0',
    bgColor: '#27303f',
    shopPrice: 2,
    effects: {
      wallPen: true,
    },
  },
  eraser: {
    id: 'eraser',
    name: '消しゴム',
    shortName: '消しゴム',
    width: 2,
    height: 2,
    category: 'helper',
    description: 'メインハンドで使用可能。目の前の壁に書かれた文字や画像を消すことができる。',
    cranePrize: true,
    craneWeight: 12,
    accentColor: '#93c5fd',
    bgColor: '#1e3a5f',
    shopPrice: 2,
    effects: {
      wallEraser: true,
    },
  },
  pencil_case: {
    id: 'pencil_case',
    name: '筆箱',
    shortName: '筆箱',
    width: 3,
    height: 6,
    category: 'helper',
    description: 'ペンと消しゴムを無限にしまっておける便利な筆箱（サイズ 3×6）。ドラッグ＆ドロップでも収納可！',
    cranePrize: true,
    craneWeight: 10,
    accentColor: '#60a5fa',
    bgColor: '#172554',
    shopPrice: 3,
    effects: {
      isPencilCase: true,
    },
  },
  paper: {
    id: 'paper',
    name: '紙',
    shortName: '紙',
    width: 3,
    height: 4,
    category: 'helper',
    description: 'ペンと一緒に両手に持つと画面に紙が広がり、「まとめて使用」で好きな画像ファイルを壁に貼れる！',
    cranePrize: true,
    craneWeight: 12,
    accentColor: '#f8fafc',
    bgColor: '#334155',
    shopPrice: 1,
    effects: {
      wallPaper: true,
    },
  },
  medkit: {
    id: 'medkit',
    name: '医療キット',
    shortName: '医療キット',
    width: 4,
    height: 4,
    category: 'consumable',
    description: '誰の傷でも即座に直せる万能医療キット！自分（うずくまり中含む）にも、倒れている仲間にも即座に使える（サイズ 4×4）。',
    cranePrize: true,
    craneWeight: 10,
    accentColor: '#f87171',
    bgColor: '#451212',
    shopPrice: 6,
    effects: {
      sanity: 100,
      stamina: 100,
      isMedkit: true,
    },
  },
  entity_dish: {
    id: 'entity_dish',
    name: '特製エンティティ料理',
    shortName: '特製料理',
    width: 7,
    height: 7,
    category: 'consumable',
    description: '料理開発室で倒した敵から作った絶品料理（※安全性に問題はない）。食べると正気度＆スタミナ全回復、パーティープーパーに渡すと進化！（サイズ 7×7）',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#fb923c',
    bgColor: '#431407',
    effects: {
      sanity: 100,
      stamina: 100,
      isEntityDish: true,
    },
  },
  dish_bacteria_pasta: {
    id: 'dish_bacteria_pasta',
    name: 'バクテリアの黒ゴマ風パスタ',
    shortName: '黒ゴマパスタ',
    width: 7,
    height: 7,
    category: 'consumable',
    description: '【特製料理・安全】正気度＆スタミナ全回復＋40秒間、移動速度+35%＆スタミナ無限！パーティープーパーに渡すとパーティーデストロイヤーに進化！（7×7）',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#a1a1aa',
    bgColor: '#27272a',
    effects: {
      sanity: 100,
      stamina: 100,
      speedBoost: 0.35,
      speedDuration: 40,
      isJuice: true,
      isEntityDish: true,
    },
  },
  dish_hound_grill: {
    id: 'dish_hound_grill',
    name: 'ハウンドの香草グリル',
    shortName: '香草グリル',
    width: 7,
    height: 7,
    category: 'consumable',
    description: '【特製料理・安全】スタミナ全回復＆正気度+60＋35秒間、野獣のように移動速度+60%！パーティープーパーに渡すと進化！（7×7）',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#f59e0b',
    bgColor: '#451a03',
    effects: {
      sanity: 60,
      stamina: 100,
      speedBoost: 0.6,
      speedDuration: 35,
      isEntityDish: true,
    },
  },
  dish_skin_stealer_steak: {
    id: 'dish_skin_stealer_steak',
    name: 'スキンスティーラーの熟成ステーキ',
    shortName: '熟成ステーキ',
    width: 7,
    height: 7,
    category: 'consumable',
    description: '【特製料理・安全】正気度＆スタミナ全回復＋18秒間、無敵シールドで敵に捕まらない！パーティープーパーに渡すと進化！（7×7）',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#ef4444',
    bgColor: '#450a0a',
    effects: {
      sanity: 100,
      stamina: 100,
      invincibleSeconds: 18,
      isEntityDish: true,
    },
  },
  dish_smiler_curry: {
    id: 'dish_smiler_curry',
    name: 'スマイラーの漆黒スパイスカレー',
    shortName: '漆黒カレー',
    width: 7,
    height: 7,
    category: 'consumable',
    description: '【特製料理・安全】正気度＆スタミナ全回復＋懐中電灯の電池を満タン充電＋25秒間、速度+35%！パーティープーパーに渡すと進化！（7×7）',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#eab308',
    bgColor: '#1e1b4b',
    effects: {
      sanity: 100,
      stamina: 100,
      speedBoost: 0.35,
      speedDuration: 25,
      rechargeFlashlightFull: true,
      isEntityDish: true,
    },
  },
  dish_partygoer_cake: {
    id: 'dish_partygoer_cake',
    name: 'パーティーゴアーの特製ケーキ',
    shortName: '特製ケーキ',
    width: 7,
    height: 7,
    category: 'consumable',
    description: '【特製料理・安全】正気度＆スタミナ全回復＋通常コイン15枚ゲット＋25秒間ジャンプ力大幅UP！パーティープーパーに渡すと進化！（7×7）',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#f472b6',
    bgColor: '#500724',
    effects: {
      sanity: 100,
      stamina: 100,
      bonusCoins: 15,
      jumpBoostDuration: 25,
      isEntityDish: true,
    },
  },
  dish_deathmoth_chips: {
    id: 'dish_deathmoth_chips',
    name: 'デスモスのサクサク羽チップ',
    shortName: '羽チップ',
    width: 7,
    height: 7,
    category: 'consumable',
    description: '【特製料理・安全】スタミナ全回復＆正気度+50＋45秒間、羽のように軽くなりジャンプ力大幅UP＆速度+30%！パーティープーパーに渡すと進化！（7×7）',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#d97706',
    bgColor: '#422006',
    effects: {
      sanity: 50,
      stamina: 100,
      speedBoost: 0.3,
      speedDuration: 45,
      jumpBoostDuration: 45,
      isEntityDish: true,
    },
  },
  dish_clump_stew: {
    id: 'dish_clump_stew',
    name: 'クランプの濃厚煮込みシチュー',
    shortName: '濃厚シチュー',
    width: 7,
    height: 7,
    category: 'consumable',
    description: '【特製料理・安全】正気度＆スタミナ全回復＋60秒間、正気度が一切減らない＆うずくまり中も即復活！パーティープーパーに渡すと進化！（7×7）',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#fb7185',
    bgColor: '#4c0519',
    effects: {
      sanity: 100,
      stamina: 100,
      sanityShieldDuration: 60,
      reviveSelfIfDowned: true,
      isEntityDish: true,
    },
  },
  dish_wretch_ramen: {
    id: 'dish_wretch_ramen',
    name: 'レッチの激辛スタミナラーメン',
    shortName: '激辛ラーメン',
    width: 7,
    height: 7,
    category: 'consumable',
    description: '【特製料理・安全】最強の一杯！正気度＆スタミナ全回復＋45秒間、無敵＆速度+55%＆スタミナ無限＆ジャンプ力UP！パーティープーパーに渡すと進化！（7×7）',
    cranePrize: false,
    craneWeight: 0,
    accentColor: '#dc2626',
    bgColor: '#450a0a',
    effects: {
      sanity: 100,
      stamina: 100,
      speedBoost: 0.55,
      speedDuration: 45,
      isJuice: true,
      invincibleSeconds: 45,
      jumpBoostDuration: 45,
      isEntityDish: true,
    },
  },
};

export const ITEM_TYPE_LIST: ItemTypeId[] = Object.keys(ITEM_DEFINITIONS) as ItemTypeId[];

export const PLUSH_CRAFT_LIST: ItemTypeId[] = [
  'dog_plush',
  'cat_plush',
  'turtle_plush',
  'axolotl_plush',
  'dolphin_plush',
  'bird_plush',
  'otter_plush',
  'lion_plush',
  'crocodile_plush',
];
