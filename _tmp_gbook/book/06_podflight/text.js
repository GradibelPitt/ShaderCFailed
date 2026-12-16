// 逃生舱飞行（moonstation.html 里坐上逃生舱之后）的 G 小册子页面。顺序 = 翻页顺序。
// img = 同一文件夹里的图片；cap = 照片下面的手写小字；title = 标题；text = 正文（[ ] 里每个引号是一段）。en = 英文，zh = 中文。
SCF_BOOK.add('pod', {
  relay: {
    img: 'relay.jpg',
    cap: { en: 'relay 0417', zh: '中继站 0417' },
    title: { en: 'Relay 0417', zh: '中继站 0417' },
    text: {
      en: ['Fly the pod to RELAY 0417: the green beacon.',
           'Mouse turns, <kbd>W</kbd> <kbd>S</kbd> thrust, <kbd>A</kbd> <kbd>D</kbd> sideways, <kbd>Space</kbd> <kbd>C</kbd> up and down, <kbd>Q</kbd> <kbd>E</kbd> roll, <kbd>Shift</kbd> boost, <kbd>X</kbd> brake.'],
      zh: ['把逃生舱开到中继站 0417：那个绿色的信标。',
           '鼠标转向，<kbd>W</kbd> <kbd>S</kbd> 前进后退，<kbd>A</kbd> <kbd>D</kbd> 左右平移，<kbd>Space</kbd> <kbd>C</kbd> 上升下降，<kbd>Q</kbd> <kbd>E</kbd> 翻滚，<kbd>Shift</kbd> 加速，<kbd>X</kbd> 刹车。'],
    },
  },
  ring: {
    img: 'ring.jpg',
    cap: { en: 'the green ring', zh: '绿色圆环' },
    title: { en: 'The green ring', zh: '绿色圆环' },
    text: { en: 'Bring the pod into the green ring above the pad and hold it still to dock.', zh: '把逃生舱开进停机坪上方的绿色圆环里，停稳不动就能对接。' },
  },
});
