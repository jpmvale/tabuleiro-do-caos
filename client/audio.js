// Sons sintetizados curtos (sem arquivos).
let ac = null;
const tones = { dado: [[440, 0.05], [660, 0.05], [880, 0.08]], vez: [[523, 0.1], [784, 0.15]], trofeu: [[523, 0.1], [659, 0.1], [784, 0.1], [1046, 0.25]] };
export function beep(k) {
  try {
    ac ||= new AudioContext();
    let t = ac.currentTime;
    for (const [f, d] of tones[k] || []) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); t += d;
    }
  } catch { /* sem áudio */ }
}
