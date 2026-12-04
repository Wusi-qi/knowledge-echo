const player = new URL('../assets/motion-lab.html?view=player', import.meta.url);

export function mountCaffeinePlayer(host, {onState, onStep = () => {}, timeoutMs = 8000}) {
  const frame = document.createElement('iframe');
  frame.title = '咖啡因受体机制动画';
  let ready = false;
  let closed = false;
  let timer;

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    window.removeEventListener('message', receive);
    frame.remove();
  }
  function fail(reason) {
    close();
    onState({type:'fallback', reason});
  }
  function receive(event) {
    const step = event.data;
    if (event.origin !== player.origin || event.source !== frame.contentWindow ||
        step?.type !== 'knowledge-echo:motion-step' || !Number.isInteger(step.index) ||
        step.index < 0 || step.index > 3 || typeof step.title !== 'string' || typeof step.text !== 'string') return;
    // The existing player sends its first step only after mounting and rendering the scene.
    if (!ready) {
      ready = true;
      clearTimeout(timer);
      onState({type:'ready'});
    }
    if (!closed) onStep({index:step.index, title:step.title, text:step.text});
  }

  window.addEventListener('message', receive);
  frame.addEventListener('error', () => {if (!closed) fail('resource-unavailable');});
  frame.addEventListener('load', () => {
    if (!ready && !closed && !frame.contentDocument?.getElementById('clock')?.textContent.trim()) {
      fail('resource-unavailable');
    }
  });
  frame.src = player.href;
  timer = setTimeout(() => fail('ready-timeout'), timeoutMs);
  onState({type:'loading'});
  host.replaceChildren(frame);
  return close;
}
