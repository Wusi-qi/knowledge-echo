/* The training photo is shown in its original 268 × 166 coordinate space. */
window.ApertureExperiment = (() => {
  const stops = [1.8, 2.8, 4, 5.6, 8, 11, 16];
  const blurByStop = [5, 4.1, 3.3, 2.4, 1.6, .8, 0];
  const svgNS = 'http://www.w3.org/2000/svg';
  const bladeCount = 7;
  const focalLength = 50;
  let instance = 0;

  const polar = (radius, angle) => [78 + radius * Math.cos(angle), 78 + radius * Math.sin(angle)];
  const xy = point => point.map(value => value.toFixed(2)).join(' ');

  function bladePaths(radius) {
    const pitch = 2 * Math.PI / bladeCount;
    const twist = .21 + (1 - radius / 37) * .42;
    const seams = Array.from({length:bladeCount + 1}, (_,i) => {
      const angle = i * pitch - Math.PI / 2;
      return {
        outer:polar(54,angle), outerControl:polar(45,angle + twist * .14),
        innerControl:polar(radius + (54 - radius) * .25,angle + twist * 1.27),
        inner:polar(radius,angle + twist)
      };
    });
    return seams.slice(0,-1).map((a,i) => {
      const b = seams[i + 1], innerMid = polar(radius * .86,(i + .5) * pitch - Math.PI / 2 + twist);
      return 'M '+xy(a.outer)+' C '+xy(a.outerControl)+' '+xy(a.innerControl)+' '+xy(a.inner)
        +' Q '+xy(innerMid)+' '+xy(b.inner)+' C '+xy(b.innerControl)+' '+xy(b.outerControl)+' '+xy(b.outer)
        +' A 54 54 0 0 0 '+xy(a.outer)+' Z';
    });
  }

  function create(photo) {
    const id = 'iris-'+(++instance);
    const root = document.createElement('section');
    root.className = 'wmini aperture-experiment';
    root.innerHTML = `
      <div class="wmini-head"><span>光圈与景深</span><small>原理示意</small></div>
      <div class="aperture-views">
        <figure class="aperture-lens">
          <svg viewBox="0 0 156 156" role="img" aria-label="七片光圈叶片和有效孔径">
            <defs>
              <radialGradient id="${id}-body" cx=".38" cy=".28" r=".75"><stop stop-color="#595171"/><stop offset="1" stop-color="#201933"/></radialGradient>
              <radialGradient id="${id}-glass" cx=".34" cy=".24" r=".82"><stop stop-color="#7452ac"/><stop offset=".65" stop-color="#31214f"/><stop offset="1" stop-color="#150f25"/></radialGradient>
              <linearGradient id="${id}-blade" x2=".75" y2="1"><stop stop-color="#c9b9e1"/><stop offset=".49" stop-color="#9a84ba"/><stop offset="1" stop-color="#544269"/></linearGradient>
            </defs>
            <circle cx="78" cy="80" r="70" fill="#4d3579" opacity=".16"/>
            <circle cx="78" cy="78" r="69" fill="url(#${id}-body)" stroke="#afa0c9"/>
            <circle cx="78" cy="78" r="64" fill="none" stroke="#a795c1" stroke-width="2" stroke-dasharray="1.1 3.9" opacity=".52"/>
            <circle cx="78" cy="78" r="58" fill="#211830" stroke="#b39ad2" stroke-opacity=".45" stroke-width="2"/>
            <circle cx="78" cy="78" r="54" fill="url(#${id}-glass)"/>
            <ellipse cx="71" cy="68" rx="19" ry="7" transform="rotate(-30 71 68)" fill="#e1caff" opacity=".18"/>
            <g class="aperture-blades" fill="url(#${id}-blade)" stroke="#493759" stroke-width=".9" stroke-linejoin="round"></g>
            <circle cx="78" cy="78" r="54.4" fill="none" stroke="#ebd7ff" stroke-opacity=".56"/>
            <path d="M37 37 A58 58 0 0 1 73 20" fill="none" stroke="#f3e5ff" stroke-linecap="round" opacity=".65"/>
          </svg>
          <figcaption>镜头叶片</figcaption>
        </figure>
        <figure class="aperture-photo">
          <svg viewBox="0 0 268 166" role="img" aria-label="玩具猫主体保持清晰，背景虚化随光圈变化">
            <defs>
              <filter id="${id}-blur" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feGaussianBlur edgeMode="duplicate"/></filter>
              <clipPath id="${id}-subject"><path d="M129 166 Q131 151 145 137 Q134 128 133 111 Q132 101 137 94 Q134 86 136 75 Q142 68 158 81 Q171 76 184 80 Q198 68 204 72 Q209 76 207 94 Q216 112 209 124 Q205 133 201 137 Q214 150 219 166 Z"/></clipPath>
            </defs>
            <image width="268" height="166" filter="url(#${id}-blur)"/>
            <image width="268" height="166" clip-path="url(#${id}-subject)"/>
          </svg>
          <figcaption>背景虚化</figcaption>
        </figure>
      </div>
      <div class="wmini-label"><span>光圈 f 值</span><span>f/1.8 – f/16</span></div>
      <input type="range" min="0" max="6" step="1" value="0" aria-label="光圈 f 值">
      <output></output>
      <p class="wmini-note">固定焦距 50 mm、主体距离与背景距离。孔径按焦距 ÷ f 值估算；照片虚化仅作定性演示。</p>`;
    for (const image of root.querySelectorAll('image')) image.setAttribute('href',photo);
    const group = root.querySelector('.aperture-blades');
    const blades = Array.from({length:bladeCount}, () => group.appendChild(document.createElementNS(svgNS,'path')));
    const filter = root.querySelector('feGaussianBlur');
    const input = root.querySelector('input');
    const output = root.querySelector('output');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let radius = 37, blur = blurByStop[0], frame;
    function paint() {
      for (const [index, path] of bladePaths(radius).entries()) blades[index].setAttribute('d',path);
      filter.setAttribute('stdDeviation',blur.toFixed(2));
    }
    function update(animate) {
      cancelAnimationFrame(frame);
      const index = Number(input.value), f = stops[index], diameter = focalLength / f;
      const targetRadius = 37 * stops[0] / f, targetBlur = blurByStop[index];
      const label = 'f/'+f+' · 有效孔径约 '+diameter.toFixed(1)+' mm';
      output.textContent = label;input.setAttribute('aria-valuetext',label);
      if (!animate || reducedMotion.matches) {
        radius = targetRadius;blur = targetBlur;paint();return;
      }
      const initialRadius = radius, initialBlur = blur, start = performance.now();
      function tick(now) {
        if (!root.isConnected) return;
        const t = Math.min(1,(now-start)/280), eased = 1 - (1-t)**3;
        radius = initialRadius + (targetRadius-initialRadius)*eased;
        blur = initialBlur + (targetBlur-initialBlur)*eased;
        paint();
        if (t < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }
    input.addEventListener('input',() => update(true));
    update(false);
    return root;
  }

  return {create};
})();
