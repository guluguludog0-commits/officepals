// The export accepts only generated numbers and a closed set of status strings.
// No session labels, tool arguments, or paths are needed to draw it.
export function postcardStatus(a, zh) {
  if (a.wait) return a.wait.kind === 'question' ? (zh ? '等你回答' : 'Question') : (zh ? '等你批准' : 'Approval');
  if (a.idling) return zh ? '休息中' : 'On break';
  const actions = { think: ['思考中', 'Thinking'], type: ['敲键盘', 'Typing'], read: ['阅读中', 'Reading'],
    write: ['写计划', 'Planning'], post: ['投递中', 'Posting'], carry: ['搬运中', 'Carrying'] };
  return Object.hasOwn(actions, a.activity) ? actions[a.activity][zh ? 0 : 1] : (zh ? '工作中' : 'Working');
}

export function drawPostcard(frame, people, total, waiting, zh) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1800 / Math.max(frame.width, frame.height));
  const w = canvas.width = Math.max(1, Math.round(frame.width * scale));
  const h = Math.max(1, Math.round(frame.height * scale));
  const unit = Math.max(0.6, Math.min(1.5, w / 900));
  const columns = Math.max(1, Math.floor((w - 30 * unit) / (136 * unit)));
  canvas.height = h + Math.ceil((64 + 25 * Math.ceil(people.length / columns)) * unit);
  const g = canvas.getContext('2d');
  g.fillStyle = '#eee8f5';
  g.fillRect(0, 0, w, h);
  g.drawImage(frame, 0, 0, w, h);
  g.scale(unit, unit);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 12px system-ui';
  people.forEach(({ x, y, onScreen, waits }, i) => {
    if (!onScreen) return;
    const px = x * w / unit, py = y * h / unit;
    g.fillStyle = waits ? '#9d3550' : '#514465';
    g.beginPath(); g.arc(px, py, 10, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'white'; g.fillText(String(i + 1), px, py);
  });
  g.translate(0, h / unit);
  g.fillStyle = '#fff9f1';
  g.fillRect(0, 0, w / unit, canvas.height / unit);
  g.textAlign = 'left';
  g.fillStyle = '#403549';
  g.font = 'bold 22px system-ui'; g.fillText('OfficePals', 18, 21);
  g.font = '14px system-ui';
  g.fillText(zh ? `共 ${total} 位在岗 · ${waiting} 位等你处理` : `${total} on duty · ${waiting} waiting for you`, 18, 45);
  people.forEach(({ status }, i) => {
    g.fillText(`${i + 1}  ·  ${status}`, 18 + (i % columns) * 136, 70 + Math.floor(i / columns) * 25);
  });
  return canvas;
}
