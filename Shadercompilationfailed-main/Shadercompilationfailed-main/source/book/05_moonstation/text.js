// 月球空间站（moonstation.html）的 G 小册子页面。顺序 = 翻页顺序。
// 后三页（裂缝、光墙、吊架）一直只有照片，text 是空的，想加字就填进引号里。
// img = 同一文件夹里的图片；cap = 照片下面的手写小字；title = 标题；text = 正文（[ ] 里每个引号是一段）。en = 英文，zh = 中文。
SCF_BOOK.add('moon', {
  hall: {
    img: 'hall.jpg',
    cap: { en: 'the light at the end', zh: '尽头的光' },
    title: { en: 'The light at the end', zh: '尽头的光' },
    text: { en: ['A hall of the station over the Moon.', 'Walk to the light at the far end. It is a long way.'],
            zh: ['月球上空的空间站里的一座大厅。', '走向远处尽头的那道光。路很长。'] },
  },
  tug: {
    img: 'tug.jpg',
    cap: { en: 'the tug', zh: '牵引车' },
    title: { en: 'The tug', zh: '牵引车' },
    text: { en: 'Hold <kbd>Shift</kbd> to run, or take the little tug by the door: <kbd>E</kbd> to get in.', zh: '按住 <kbd>Shift</kbd> 跑，或者坐门边那辆小牵引车：按 <kbd>E</kbd> 上车。' },
  },
  hut: {
    img: 'hut.jpg',
    cap: { en: 'the crack in the cliff', zh: '悬崖上的裂缝' },
    title: { en: 'The crack in the cliff', zh: '悬崖上的裂缝' },
    text: { en: '', zh: '' },
  },
  wall: {
    img: 'wall.jpg',
    cap: { en: 'the light wall', zh: '光墙' },
    title: { en: 'The light wall', zh: '光墙' },
    text: { en: '', zh: '' },
  },
  gantry: {
    img: 'gantry.jpg',
    cap: { en: 'the gantry', zh: '吊架' },
    title: { en: 'The gantry', zh: '吊架' },
    text: { en: '', zh: '' },
  },
});
