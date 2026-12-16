// 后台（backstage.html，电影院银幕撕开之后）的 G 小册子页面。顺序 = 翻页顺序。
// img = 同一文件夹里的图片；cap = 照片下面的手写小字；title = 标题；text = 正文（[ ] 里每个引号是一段）。en = 英文，zh = 中文。
SCF_BOOK.add('backstage', {
  bench: {
    img: 'bench.jpg',
    cap: { en: 'the workbench', zh: '工作台' },
    title: { en: 'The workbench', zh: '工作台' },
    text: { en: ['Behind the screen. Everything here is grey.', '<kbd>E</kbd> to take things and open doors.'],
            zh: ['银幕后面。这里的一切都是灰色的。', '按 <kbd>E</kbd> 拿东西、开门。'] },
  },
  up: {
    img: 'up.jpg',
    cap: { en: 'taped edges', zh: '贴胶带的边缘' },
    title: { en: 'Taped edges', zh: '贴胶带的边缘' },
    text: { en: 'Left click with the grapple launcher in your hand fires the hook; aim at the taped edges and pull yourself up. Right click or <kbd>Space</kbd> lets go.',
            zh: '手里拿着抓钩发射器时，鼠标左键发射钩子；瞄准贴了胶带的边缘，把自己拉上去。鼠标右键或 <kbd>Space</kbd> 松开。' },
  },
  door: {
    img: 'door.jpg',
    cap: { en: 'the door at the top', zh: '顶上的门' },
    title: { en: 'The door at the top', zh: '顶上的门' },
    text: { en: 'The way out is up.', zh: '出口在上面。' },
  },
});
