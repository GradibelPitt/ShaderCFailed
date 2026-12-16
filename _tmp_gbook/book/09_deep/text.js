// 深渊（黑塔下面 The Deep，blacktower.html 里）的 G 小册子页面。顺序 = 翻页顺序。
// img = 同一文件夹里的图片；cap = 照片下面的手写小字；title = 标题；text = 正文（[ ] 里每个引号是一段）。en = 英文，zh = 中文。
SCF_BOOK.add('deep', {
  hall: {
    img: 'hall.jpg',
    cap: { en: 'the deep', zh: '深渊' },
    title: { en: 'The Deep', zh: '深渊' },
    text: {
      en: ['Under the tower, a hall of pods two hundred metres long. What sleeps in them does not sleep well.',
           'The sleepers die to one shot in the head, two in the body. They are fast: keep moving, and keep your distance.',
           'Before each bulkhead there is cover: barriers, crates, pillars. Work forward from one to the next.'],
      zh: ['塔下面，一座两百米长、摆满了舱的大厅。睡在里面的东西睡得并不安稳。',
           '沉睡者头部一枪、身体两枪就会倒下。它们很快：一直移动，保持距离。',
           '每道隔离门前都有掩体：路障、箱子、柱子。从一个掩体推进到下一个。'],
    },
  },
  shepherd: {
    img: 'shepherd.jpg',
    cap: { en: 'the shepherd', zh: '牧者' },
    title: { en: 'The Shepherd', zh: '牧者' },
    text: {
      en: ['Its eye sweeps a beam across the floor: put a pillar between you and it. When it reaches for you with a leg, get out from under it, and jump the ring that runs out over the floor.',
           'Its knees burn: shoot them out. Then its eye opens.'],
      zh: ['它的眼睛会在地面上扫出一道光束：让柱子挡在你和它之间。它伸腿抓你的时候，从它下面躲开，再跳过在地面上扩散开的光环。',
           '它的膝盖在燃烧：把它们打掉。然后它的眼睛就会睁开。'],
    },
  },
});
