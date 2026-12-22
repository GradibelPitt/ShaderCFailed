// 医院（hospital.html）的 G 小册子页面。医院的页面会跟着剧情变：
//   lin / lin-file：还没找林医生、或者已经拿到档案时；key + records：林医生让你去拿档案时（拿到钥匙后 key 页不再出现）；
//   card + 413：医院变成没贴图的灰色之后（拿到工作证 / 开了 413 门后各自消失）。
// img = 同一文件夹里的图片；cap = 照片下面的手写小字；title = 标题；text = 正文（[ ] 里每个引号是一段）。en = 英文，zh = 中文。
SCF_BOOK.add('hospital', {
  lin: {
    img: 'lin.jpg',
    cap: { en: 'dr. lin', zh: '林医生' },
    title: { en: 'Dr. Lin', zh: '林医生' },
    text: {
      en: ['A hospital floor: clean, quiet, sunny. Ward 407 is yours.',
           'Her office is at the end of the hall.',
           '<kbd>E</kbd> to read, use or talk, when you are close enough. Keypads take the number keys and <kbd>Enter</kbd>.'],
      zh: ['一层医院病房：干净、安静、阳光充足。407 病房是你的。',
           '她的办公室在走廊尽头。',
           '走近了按 <kbd>E</kbd> 阅读、使用或交谈。密码锁用数字键和 <kbd>Enter</kbd>。'],
    },
  },
  'lin-file': {
    img: 'lin.jpg',
    cap: { en: 'dr. lin', zh: '林医生' },
    title: { en: 'Dr. Lin', zh: '林医生' },
    text: { en: 'You have your file. Dr. Lin is waiting for it.', zh: '你拿到了你的档案。林医生在等着它。' },
  },
  key: {
    img: 'key.jpg',
    cap: { en: 'the key', zh: '钥匙' },
    title: { en: 'The key', zh: '钥匙' },
    text: { en: 'Records is locked; the key is on your bed in 407.', zh: '档案室锁着；钥匙在 407 你的床上。' },
  },
  records: {
    img: 'records.jpg',
    cap: { en: 'cabinet 405 - 408', zh: '405 - 408 号柜' },
    title: { en: 'Cabinet 405 - 408', zh: '405 - 408 号柜' },
    text: { en: 'Bring Dr. Lin your file. It is in Records, next door to her office, in the cabinet marked 405 - 408.', zh: '把你的档案拿给林医生。它在她办公室隔壁的档案室里，标着 405 - 408 的柜子里。' },
  },
  card: {
    img: 'card.jpg',
    cap: { en: 'the id card', zh: '工作证' },
    title: { en: 'The ID card', zh: '工作证' },
    text: {
      en: ['Nothing here was finished. Read things again: what is printed on them now is what was always underneath.', 'Dr. Lin\'s ID card is on her desk.'],
      zh: ['这里什么都没有做完。把东西再读一遍：现在印在上面的，才是一直藏在底下的。', '林医生的工作证在她桌上。'],
    },
  },
  413: {
    img: '413.jpg',
    cap: { en: 'door 413', zh: '413 号门' },
    title: { en: 'Door 413', zh: '413 号门' },
    text: { en: 'The door at the end of the hall, 413, has a card reader.', zh: '走廊尽头的 413 号门上有个读卡器。' },
  },
});
