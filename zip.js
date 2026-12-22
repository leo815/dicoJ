'use strict';
// Lecture et écriture de fichiers .zip, sans bibliothèque extérieure.
const Zip = (() => {
  const table = new Uint32Array(256).map((_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc32(octets) {
    let c = 0xffffffff;
    for (let i = 0; i < octets.length; i++) c = table[(c ^ octets[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function entete(taille) {
    const b = new Uint8Array(taille), v = new DataView(b.buffer);
    return { b, u16: (p, x) => v.setUint16(p, x, true), u32: (p, x) => v.setUint32(p, x, true) };
  }
  // fichiers : [{nom, data: Uint8Array | Blob}]
  async function creer(fichiers) {
    const parties = [], repertoire = [];
    const d = new Date();
    const heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const jour = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let position = 0;
    for (const f of fichiers) {
      const octets = f.data instanceof Blob ? new Uint8Array(await f.data.arrayBuffer()) : f.data;
      const nom = new TextEncoder().encode(f.nom), crc = crc32(octets);
      const l = entete(30);
      l.u32(0, 0x04034b50); l.u16(4, 20); l.u16(6, 0x800); l.u16(10, heure); l.u16(12, jour);
      l.u32(14, crc); l.u32(18, octets.length); l.u32(22, octets.length); l.u16(26, nom.length);
      parties.push(l.b, nom, f.data instanceof Blob ? f.data : octets);
      const c = entete(46);
      c.u32(0, 0x02014b50); c.u16(4, 20); c.u16(6, 20); c.u16(8, 0x800); c.u16(12, heure); c.u16(14, jour);
      c.u32(16, crc); c.u32(20, octets.length); c.u32(24, octets.length); c.u16(28, nom.length); c.u32(42, position);
      repertoire.push(c.b, nom);
      position += 30 + nom.length + octets.length;
    }
    const tailleRep = repertoire.reduce((s, x) => s + x.length, 0);
    const fin = entete(22);
    fin.u32(0, 0x06054b50); fin.u16(8, fichiers.length); fin.u16(10, fichiers.length);
    fin.u32(12, tailleRep); fin.u32(16, position);
    return new Blob([...parties, ...repertoire, fin.b], { type: 'application/zip' });
  }
  // Renvoie une Map nom -> fonction asynchrone donnant le contenu.
  async function lire(blob) {
    const tout = new Uint8Array(await blob.arrayBuffer());
    const v = new DataView(tout.buffer);
    let fin = tout.length - 22;
    while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
    if (fin < 0) throw new Error('zip illisible');
    const nombre = v.getUint16(fin + 10, true);
    let p = v.getUint32(fin + 16, true);
    const fichiers = new Map();
    for (let i = 0; i < nombre; i++) {
      const methode = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true);
      const taille = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true);
      const le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
      const nom = new TextDecoder().decode(tout.subarray(p + 46, p + 46 + ln));
      const debut = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const brut = tout.subarray(debut, debut + taille);
      fichiers.set(nom, async () => {
        let octets = brut;
        if (methode === 8) {
          const flux = new Blob([brut]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
          octets = new Uint8Array(await new Response(flux).arrayBuffer());
        } else if (methode !== 0) throw new Error('compression inconnue');
        if (crc32(octets) !== crc) throw new Error('fichier abîmé');
        return octets;
      });
      p += 46 + ln + le + lc;
    }
    return fichiers;
  }
  return { creer, lire };
})();
