'use strict';
/* ---------- Caractéristiques proposées au départ (modifiables dans l'appli) ---------- */
const DEPART = [
  { id: 'lame', nom: 'Type de lame', type: 'liste', choix: ['Yatagan', 'Droite', 'Pied de mouton'] },
  { id: 'acier', nom: 'Acier de la lame', type: 'liste', choix: ['Inox', 'Carbone', 'Damas'] },
  { id: 'taille', nom: 'Taille (cm)', type: 'texte' },
  { id: 'manche', nom: 'Bois ou matière du manche', type: 'liste', choix: ['Amourette', 'Bois de rose', 'Buis', 'Chêne', 'Corne', 'Ébène', 'Frêne', 'Genévrier', 'Noyer', 'Olivier', 'Os', 'Pistachier'] },
  { id: 'mouche', nom: 'Type de mouche', type: 'liste', choix: ['Abeille forgée', 'Abeille soudée', 'Abeille ciselée', 'Trèfle', 'Coquille Saint-Jacques'] },
  { id: 'plein-manche', nom: 'Plein manche', type: 'oui' },
  { id: 'queue-scorpion', nom: 'Queue de scorpion', type: 'oui' },
  { id: 'aile-pigeon', nom: 'Aile de pigeon', type: 'oui' },
  { id: 'notes', nom: 'Notes', type: 'long' }
];
const TYPES = { liste: 'Choix dans une liste', oui: 'Oui / Non', texte: 'Texte ou nombre libre', long: 'Texte long' };

let db, couteaux = [], champs = [], collections = [], reglages = { taille: 1, derniereSauvegarde: null };
let recherche = '', filtres = {}, brouillon = null, modifie = false, urls = [];

/* ---------- Enregistrement sur le téléphone (IndexedDB) ---------- */
function ouvrir() {
  return new Promise((ok, non) => {
    const r = indexedDB.open('mes-laguiole', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('couteaux', { keyPath: 'id' });
      r.result.createObjectStore('divers');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => non(r.error);
  });
}
function transaction(stores, action) {
  return new Promise((ok, non) => {
    const t = db.transaction(stores, 'readwrite');
    const res = action(t);
    t.oncomplete = () => ok(res);
    t.onerror = t.onabort = () => non(t.error);
  });
}
const lireTout = (store, cle) => new Promise((ok, non) => {
  const s = db.transaction(store).objectStore(store);
  const r = cle ? s.get(cle) : s.getAll();
  r.onsuccess = () => ok(r.result);
  r.onerror = () => non(r.error);
});
const ecrireChamps = () => transaction(['divers'], t => t.objectStore('divers').put(champs, 'champs'));
const ecrireCollections = () => transaction(['divers'], t => t.objectStore('divers').put(collections, 'collections'));
const ecrireReglages = () => transaction(['divers'], t => t.objectStore('divers').put(reglages, 'reglages'));

/* ---------- Outils d'affichage ---------- */
function h(balise, props = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...enfants.flat().filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
const $ = s => document.querySelector(s);
const bouton = (texte, onclick, classe = '', extra = {}) => h('button', { type: 'button', className: classe, onclick, ...extra }, texte);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sansAccent = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/’/g, "'");
const trier = liste => [...liste].sort((a, b) => a.localeCompare(b, 'fr'));
function urlPhoto(blob) { const u = URL.createObjectURL(blob); urls.push(u); return u; }
function valeurTexte(champ, v) { return champ.type === 'oui' ? (v ? 'Oui' : '') : (v || ''); }

let minuterie;
function message(texte) {
  const t = $('#toast');
  t.textContent = texte; t.classList.add('visible');
  clearTimeout(minuterie);
  minuterie = setTimeout(() => t.classList.remove('visible'), 3500);
}
// Boîte de dialogue à grands boutons. Renvoie les valeurs saisies, ou null si annulé.
function dialogue({ texte, saisie, valeur = '', type, ok = 'Valider', annuler = 'Annuler', danger }) {
  return new Promise(resoudre => {
    const d = $('#dialog');
    const champ = saisie ? h('input', { type: 'text', value: valeur, 'aria-label': saisie, autocapitalize: 'sentences' }) : null;
    const choixType = type ? h('select', { 'aria-label': 'Genre de réponse' }, Object.entries(TYPES).map(([k, v]) => h('option', { value: k }, v))) : null;
    let resultat = null;
    const valider = e => {
      e.preventDefault();
      if (champ && !champ.value.trim()) { champ.focus(); return; }
      resultat = { valeur: champ ? champ.value.trim() : true, type: choixType?.value };
      d.close();
    };
    d.replaceChildren(h('form', { onsubmit: valider },
      h('p', {}, texte), champ,
      choixType && h('label', { className: 'champ' }, 'Genre de réponse'), choixType,
      h('div', { className: 'rang' },
        bouton(annuler, () => d.close()),
        h('button', { type: 'submit', className: danger ? 'danger' : 'principal' }, ok))));
    d.onclose = () => resoudre(resultat);
    d.showModal();
  });
}

/* ---------- Navigation (le bouton « retour » d'Android fonctionne) ---------- */
let page = { nom: 'liste' }, profondeur = 0;
function aller(nom, id, remplacer) {
  page = { nom, id };
  if (!remplacer) profondeur++;
  history[remplacer ? 'replaceState' : 'pushState']({ ...page, profondeur }, '');
  afficher(); window.scrollTo(0, 0);
}
const retour = () => history.back();
window.addEventListener('popstate', async e => {
  if ($('#dialog').open) $('#dialog').close();
  if (modifie) {
    history.pushState({ ...page, profondeur }, '');
    if (!await dialogue({ texte: 'Quitter sans enregistrer ?', ok: 'Quitter', annuler: 'Rester', danger: true })) return;
    modifie = false; history.back(); return;
  }
  const s = e.state || { nom: 'liste', profondeur: 0 };
  profondeur = s.profondeur; page = { nom: s.nom, id: s.id };
  afficher(); window.scrollTo(0, 0);
});

function afficher() {
  urls.forEach(URL.revokeObjectURL); urls = [];
  if (page.nom !== 'modifier') brouillon = null;
  const vue = { liste: vueListe, collections: vueCollections, collection: vueCollection, choisir: vueChoisir, fiche: vueFiche, modifier: vueModifier, filtres: vueFiltres, menu: vueMenu, champs: vueChamps }[page.nom];
  $('#top').replaceChildren(); $('#main').replaceChildren(); $('#bottom').replaceChildren();
  vue();
}
function entete(titre, avecRetour = true, ...droite) {
  $('#top').replaceChildren(...[avecRetour && bouton('← Retour', retour), h('h1', {}, titre), ...droite].filter(Boolean));
}

/* ---------- Recherche ---------- */
const MOTS_IGNORES = new Set(['couteau', 'couteaux', 'en', 'de', 'des', 'du', 'd', 'l', 'la', 'le', 'les', 'un', 'une', 'avec', 'a', 'au', 'et']);
function texteRecherche(c) {
  const morceaux = [c.nom];
  for (const ch of champs) {
    const v = c.valeurs[ch.id];
    if (!v) continue;
    morceaux.push(ch.nom);
    if (ch.type !== 'oui') morceaux.push(v);
  }
  return sansAccent(morceaux.join(' '));
}
function correspond(c, texte) {
  const mots = sansAccent(texte).split(/[\s',;]+/).filter(m => m && !MOTS_IGNORES.has(m))
    .map(m => m.length > 3 ? m.replace(/[sx]$/, '') : m);
  const t = texteRecherche(c);
  return mots.every(m => t.includes(m));
}
const parNom = liste => [...liste].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
function resultats() {
  return parNom(couteaux.filter(c => correspond(c, recherche) &&
      Object.entries(filtres).every(([id, choisis]) => choisis.includes(valeurTexte(champs.find(x => x.id === id), c.valeurs[id])))));
}
const nbFiltres = () => Object.values(filtres).reduce((s, x) => s + x.length, 0);

/* ---------- Une ligne de la liste ---------- */
function carte(c, props) {
  const resume = champs.filter(ch => ch.type !== 'long' && c.valeurs[ch.id])
    .map(ch => ch.type === 'oui' ? ch.nom : ch.id === 'taille' ? `${c.valeurs[ch.id]} cm`.replace(/cm cm$/, 'cm') : c.valeurs[ch.id]).slice(0, 4).join(' · ');
  return h('button', { type: 'button', className: 'carte', ...props },
    c.photo ? h('img', { className: 'vignette', src: urlPhoto(c.photo), alt: '' }) : h('span', { className: 'vignette' }, 'Sans photo'),
    h('span', {}, h('strong', {}, c.nom), h('span', { className: 'discret' }, resume)));
}

/* ---------- Écran : liste ---------- */
function vueListe() {
  entete('Mes Laguiole', false, bouton('Menu', () => aller('menu')));
  const zone = h('div'), compte = h('p', { className: 'discret', 'aria-live': 'polite' });
  const remplir = () => {
    const liste = resultats();
    compte.textContent = `${liste.length} couteau${liste.length > 1 ? 'x' : ''}` + (liste.length !== couteaux.length ? ` sur ${couteaux.length}` : '');
    urls.forEach(URL.revokeObjectURL); urls = [];
    zone.replaceChildren(...liste.map(c => carte(c, { onclick: () => aller('fiche', c.id) })));
    if (!liste.length) zone.append(h('p', {}, couteaux.length ? 'Aucun couteau ne correspond.' : 'La collection est vide. Touchez « Ajouter un couteau » pour commencer.'));
  };
  const saisie = h('input', { type: 'search', value: recherche, placeholder: 'Rechercher (ex. : frêne)', 'aria-label': 'Rechercher', oninput: e => { recherche = e.target.value; remplir(); } });
  const age = reglages.derniereSauvegarde ? (Date.now() - reglages.derniereSauvegarde) / 864e5 : Infinity;
  if (couteaux.length && age > 30) $('#main').append(h('div', { className: 'info' },
    h('p', { style: 'margin:0 0 .6rem' }, 'Pensez à sauvegarder la collection.'), bouton('Sauvegarder maintenant', () => aller('menu'))));
  $('#main').append(...[saisie,
    h('div', { className: 'rang', style: 'margin-top:.6rem' },
      bouton(nbFiltres() ? `Filtres (${nbFiltres()})` : 'Filtres', () => aller('filtres')),
      bouton('Collections', () => aller('collections')),
      (recherche || nbFiltres()) ? bouton('Tout afficher', () => { recherche = ''; filtres = {}; afficher(); }) : null),
    compte, zone].filter(Boolean));
  remplir();
  $('#bottom').append(bouton('+ Ajouter un couteau', () => aller('modifier'), 'principal'));
}

/* ---------- Écran : filtres ---------- */
function vueFiltres() {
  entete('Filtres');
  const corps = $('#main');
  const valider = bouton('', retour, 'principal');
  const majBouton = () => { const n = resultats().length; valider.textContent = `Voir ${n} couteau${n > 1 ? 'x' : ''}`; };
  for (const ch of champs.filter(c => c.type !== 'long')) {
    const valeurs = trier(new Set(couteaux.map(c => valeurTexte(ch, c.valeurs[ch.id])).filter(Boolean)));
    if (!valeurs.length) continue;
    corps.append(h('h2', {}, ch.nom), h('div', { className: 'puces' }, valeurs.map(v => {
      const b = bouton(v, () => {
        const liste = filtres[ch.id] || [];
        const nouveau = liste.includes(v) ? liste.filter(x => x !== v) : [...liste, v];
        if (nouveau.length) filtres[ch.id] = nouveau; else delete filtres[ch.id];
        b.setAttribute('aria-pressed', nouveau.includes(v)); majBouton();
      }, 'puce', { 'aria-pressed': String((filtres[ch.id] || []).includes(v)) });
      return b;
    })));
  }
  if (!corps.childElementCount) corps.append(h('p', {}, 'Ajoutez d’abord des couteaux avec leurs caractéristiques.'));
  majBouton();
  $('#bottom').append(valider);
}

/* ---------- Collections : des groupes de couteaux ---------- */
const membres = col => parNom(couteaux.filter(c => col.ids.includes(c.id)));
const combien = n => `${n} couteau${n > 1 ? 'x' : ''}`;
async function basculer(col, id) {
  col.ids = col.ids.includes(id) ? col.ids.filter(x => x !== id) : [...col.ids, id];
  await ecrireCollections();
  return col.ids.includes(id);
}
async function nomDeCollection(texte, actuelle) {
  const r = await dialogue({ texte, saisie: 'Nom de la collection', valeur: actuelle?.nom || '' });
  if (!r) return null;
  if (collections.some(x => x !== actuelle && sansAccent(x.nom) === sansAccent(r.valeur))) { message('Une collection porte déjà ce nom'); return null; }
  return r.valeur;
}
function vueCollections() {
  entete('Collections');
  const main = $('#main');
  if (!collections.length) main.append(h('p', {}, 'Une collection regroupe des couteaux de votre choix, par exemple « Mes préférés ».'));
  main.append(...parNom(collections).map(col => h('button', { type: 'button', className: 'carte', onclick: () => aller('collection', col.id) },
    h('span', {}, h('strong', {}, col.nom), h('span', { className: 'discret' }, combien(membres(col).length))))));
  $('#bottom').append(bouton('+ Nouvelle collection', async () => {
    const nom = await nomDeCollection('Nom de la nouvelle collection');
    if (!nom) return;
    const col = { id: uid(), nom, ids: [] };
    collections.push(col); await ecrireCollections();
    aller('collection', col.id); aller('choisir', col.id);
  }, 'principal'));
}
function vueCollection() {
  const col = collections.find(x => x.id === page.id);
  if (!col) { aller('collections', null, true); return; }
  entete(col.nom);
  const liste = membres(col);
  $('#main').append(
    h('p', { className: 'discret' }, combien(liste.length)),
    ...liste.map(c => carte(c, { onclick: () => aller('fiche', c.id) })),
    h('div', { className: 'rang' },
      bouton('Renommer', async () => {
        const nom = await nomDeCollection('Nouveau nom de la collection', col);
        if (!nom) return;
        col.nom = nom; await ecrireCollections(); afficher();
      }),
      bouton('Supprimer la collection', async () => {
        if (!await dialogue({ texte: `Supprimer la collection « ${col.nom} » ? Les couteaux sont conservés.`, ok: 'Supprimer', annuler: 'Garder', danger: true })) return;
        collections = collections.filter(x => x !== col); await ecrireCollections(); retour();
      }, 'danger')));
  $('#bottom').append(bouton('Choisir les couteaux', () => aller('choisir', col.id), 'principal'));
}
function vueChoisir() {
  const col = collections.find(x => x.id === page.id);
  if (!col) { aller('collections', null, true); return; }
  entete('Choisir les couteaux');
  const zone = h('div');
  const remplir = texte => zone.replaceChildren(...parNom(couteaux.filter(c => correspond(c, texte))).map(c => {
    const ligne = carte(c, { 'aria-pressed': String(col.ids.includes(c.id)), onclick: async () => ligne.setAttribute('aria-pressed', await basculer(col, c.id)) });
    ligne.append(h('span', { className: 'coche', 'aria-hidden': 'true' }, '✓'));
    return ligne;
  }));
  $('#main').append(h('p', {}, `Touchez les couteaux à mettre dans « ${col.nom} ».`),
    h('input', { type: 'search', placeholder: 'Rechercher', 'aria-label': 'Rechercher', oninput: e => remplir(e.target.value), style: 'margin-bottom:.7rem' }), zone);
  if (!couteaux.length) $('#main').append(h('p', {}, 'Ajoutez d’abord des couteaux.'));
  remplir('');
  $('#bottom').append(bouton('Terminé', retour, 'principal'));
}

/* ---------- Écran : fiche d'un couteau ---------- */
function vueFiche() {
  const c = couteaux.find(x => x.id === page.id);
  if (!c) { aller('liste', null, true); return; }
  entete(c.nom);
  const lignes = champs.filter(ch => c.valeurs[ch.id]).map(ch => h('div', {}, h('dt', {}, ch.nom), h('dd', {}, valeurTexte(ch, c.valeurs[ch.id]))));
  $('#main').append(...[
    c.photo ? h('img', { className: 'grande', src: urlPhoto(c.photo), alt: `Photo de ${c.nom}` }) : null,
    lignes.length ? h('dl', {}, lignes) : h('p', { className: 'discret' }, 'Aucune caractéristique renseignée.'),
    collections.length ? h('div', {}, h('h2', {}, 'Dans les collections'), h('div', { className: 'puces' }, parNom(collections).map(col => {
      const b = bouton(col.nom, async () => b.setAttribute('aria-pressed', await basculer(col, c.id)), 'puce', { 'aria-pressed': String(col.ids.includes(c.id)) });
      return b;
    }))) : null,
    h('p'),
    bouton('Supprimer ce couteau', async () => {
      if (!await dialogue({ texte: `Supprimer définitivement « ${c.nom} » ?`, ok: 'Supprimer', annuler: 'Garder', danger: true })) return;
      collections.forEach(col => { col.ids = col.ids.filter(x => x !== c.id); });
      await transaction(['couteaux', 'divers'], t => {
        t.objectStore('couteaux').delete(c.id);
        t.objectStore('divers').put(collections, 'collections');
      });
      couteaux = couteaux.filter(x => x !== c);
      message('Couteau supprimé'); retour();
    }, 'danger large')].filter(Boolean));
  $('#bottom').append(bouton('Modifier', () => aller('modifier', c.id), 'principal'));
}

/* ---------- Écran : ajouter / modifier ---------- */
async function reduirePhoto(fichier) {
  const image = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
  const r = Math.min(1, 1600 / Math.max(image.width, image.height));
  const toile = h('canvas', { width: Math.round(image.width * r), height: Math.round(image.height * r) });
  const ctx = toile.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, toile.width, toile.height);
  ctx.drawImage(image, 0, 0, toile.width, toile.height);
  image.close();
  return new Promise((ok, non) => toile.toBlob(b => b ? ok(b) : non(new Error('photo')), 'image/jpeg', 0.85));
}
function vueModifier() {
  const existant = couteaux.find(x => x.id === page.id);
  if (!brouillon) {
    brouillon = existant ? { ...existant, valeurs: { ...existant.valeurs } } : { id: uid(), nom: '', photo: null, valeurs: {}, cree: Date.now() };
    modifie = false;
  }
  const b = brouillon;
  entete(existant ? 'Modifier' : 'Nouveau couteau');
  const corps = $('#main');
  const change = () => { modifie = true; };

  const zonePhoto = h('div', { className: 'pile' });
  const dessinerPhoto = () => {
    const prendre = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { b.photo = await reduirePhoto(f); change(); dessinerPhoto(); }
      catch { message('Impossible de lire cette image'); }
    };
    const camera = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: prendre, id: 'camera' });
    const galerie = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: prendre, id: 'galerie' });
    zonePhoto.replaceChildren(...[
      b.photo ? h('img', { className: 'grande', src: urlPhoto(b.photo), alt: 'Photo choisie' }) : null,
      h('div', { className: 'rang' }, bouton('Prendre une photo', () => camera.click()), bouton('Choisir une image', () => galerie.click())),
      b.photo ? bouton('Retirer la photo', () => { b.photo = null; change(); dessinerPhoto(); }, 'danger') : null,
      camera, galerie].filter(Boolean));
  };
  dessinerPhoto();

  const nom = h('input', { type: 'text', id: 'nom', value: b.nom, autocapitalize: 'sentences', oninput: e => { b.nom = e.target.value; change(); } });
  corps.append(zonePhoto, h('label', { className: 'champ', htmlFor: 'nom' }, 'Nom du couteau'), nom);

  for (const ch of champs) {
    const id = 'c-' + ch.id;
    const saisir = v => { if (v) b.valeurs[ch.id] = v; else delete b.valeurs[ch.id]; change(); };
    if (ch.type === 'oui') {
      const etat = () => b.valeurs[ch.id] ? `✓ ${ch.nom} : oui` : `${ch.nom} : non`;
      const bt = bouton(etat(), () => { saisir(!b.valeurs[ch.id]); bt.textContent = etat(); bt.setAttribute('aria-pressed', !!b.valeurs[ch.id]); }, 'puce large', { 'aria-pressed': String(!!b.valeurs[ch.id]), style: 'margin-top:1rem' });
      corps.append(bt);
      continue;
    }
    corps.append(h('label', { className: 'champ', htmlFor: id }, ch.nom));
    if (ch.type === 'liste') {
      const liste = h('select', { id });
      const remplir = () => {
        liste.replaceChildren(h('option', { value: '' }, '— Non renseigné —'),
          ...trier(ch.choix).map(v => h('option', { value: v }, v)),
          h('option', { value: '\u0000nouveau' }, '+ Ajouter un autre choix…'));
        liste.value = b.valeurs[ch.id] || '';
      };
      liste.onchange = async () => {
        if (liste.value !== '\u0000nouveau') { saisir(liste.value); return; }
        const v = await ajouterChoix(ch);
        if (v) saisir(v);
        remplir();
      };
      remplir(); corps.append(liste);
    } else {
      corps.append(h(ch.type === 'long' ? 'textarea' : 'input', { id, ...(ch.type === 'long' ? {} : { type: 'text' }), value: b.valeurs[ch.id] || '', oninput: e => saisir(e.target.value) }));
    }
  }
  corps.append(h('h2', {}, 'Il manque une caractéristique ?'),
    bouton('+ Nouvelle caractéristique', async () => { if (await nouveauChamp()) afficher(); }, 'large'));

  const enregistrer = bouton('Enregistrer', async () => {
    if (!b.nom.trim()) { message('Donnez d’abord un nom au couteau'); nom.focus(); return; }
    enregistrer.disabled = true;
    b.nom = b.nom.trim();
    try {
      await transaction(['couteaux'], t => t.objectStore('couteaux').put(b));
    } catch {
      enregistrer.disabled = false;
      message('Enregistrement impossible : la mémoire du téléphone est peut-être pleine'); return;
    }
    couteaux = [...couteaux.filter(x => x.id !== b.id), b];
    modifie = false; message('Couteau enregistré');
    if (existant) retour(); else aller('fiche', b.id, true);
  }, 'principal');
  $('#bottom').append(enregistrer);
}

async function ajouterChoix(ch) {
  const r = await dialogue({ texte: `Nouveau choix pour « ${ch.nom} »`, saisie: 'Nouveau choix', ok: 'Ajouter' });
  if (!r) return null;
  const existe = ch.choix.find(x => sansAccent(x) === sansAccent(r.valeur));
  if (existe) return existe;
  ch.choix.push(r.valeur); await ecrireChamps();
  return r.valeur;
}

async function nouveauChamp() {
  const r = await dialogue({ texte: 'Nom de la nouvelle caractéristique', saisie: 'Nom', type: true, ok: 'Ajouter' });
  if (!r) return false;
  if (champs.some(c => sansAccent(c.nom) === sansAccent(r.valeur))) { message('Cette caractéristique existe déjà'); return false; }
  champs.push({ id: uid(), nom: r.valeur, type: r.type, ...(r.type === 'liste' ? { choix: [] } : {}) });
  await ecrireChamps();
  return true;
}

/* ---------- Écran : gérer les caractéristiques ---------- */
function vueChamps() {
  entete('Caractéristiques');
  for (const ch of champs) {
    const bloc = h('div', { className: 'bloc' }, h('h2', {}, ch.nom), h('p', { className: 'discret' }, TYPES[ch.type]));
    bloc.append(h('div', { className: 'rang' },
      bouton('Renommer', async () => {
        const r = await dialogue({ texte: 'Nouveau nom', saisie: 'Nom', valeur: ch.nom });
        if (!r) return;
        ch.nom = r.valeur; await ecrireChamps(); afficher();
      }),
      bouton('Supprimer', async () => {
        const n = couteaux.filter(c => c.valeurs[ch.id]).length;
        if (!await dialogue({ texte: `Supprimer « ${ch.nom} » ? Cette information sera effacée de ${n} couteau(x).`, ok: 'Supprimer', danger: true })) return;
        champs = champs.filter(x => x !== ch); delete filtres[ch.id];
        couteaux.forEach(c => delete c.valeurs[ch.id]);
        await transaction(['couteaux', 'divers'], t => {
          couteaux.forEach(c => t.objectStore('couteaux').put(c));
          t.objectStore('divers').put(champs, 'champs');
        });
        afficher();
      }, 'danger')));
    if (ch.type === 'liste') {
      bloc.append(h('div', { className: 'rang', style: 'margin-top:.6rem' }, bouton('+ Ajouter un choix', async () => {
        const avant = ch.choix.length, v = await ajouterChoix(ch);
        if (!v) return;
        const y = window.scrollY; afficher(); window.scrollTo(0, y);
        message(ch.choix.length > avant ? `« ${v} » ajouté` : `« ${v} » existe déjà`);
      })));
    }
    if (ch.type === 'liste' && ch.choix.length) {
      bloc.append(h('p', { className: 'discret' }, 'Touchez un choix pour le retirer de la liste :'),
        h('div', { className: 'puces' }, trier(ch.choix).map(v => bouton(v, async () => {
          if (!await dialogue({ texte: `Retirer « ${v} » de la liste ? Les couteaux qui l’utilisent le gardent.`, ok: 'Retirer', danger: true })) return;
          ch.choix = ch.choix.filter(x => x !== v); await ecrireChamps(); afficher();
        }, 'puce'))));
    }
    $('#main').append(bloc);
  }
  $('#bottom').append(bouton('+ Nouvelle caractéristique', async () => { if (await nouveauChamp()) afficher(); }, 'principal'));
}

/* ---------- Sauvegarde, export CSV, restauration ---------- */
const dateFichier = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nomPhoto = c => `photos/${sansAccent(c.nom).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'couteau'}-${c.id}.jpg`;
function faireCSV() {
  const cellule = v => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = "'" + s; // évite qu'un tableur y voie une formule
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lignes = [['Nom', ...champs.map(c => c.nom), 'Collections', 'Photo']];
  for (const c of [...couteaux].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))) {
    lignes.push([c.nom, ...champs.map(ch => ch.type === 'oui' ? (c.valeurs[ch.id] ? 'Oui' : 'Non') : c.valeurs[ch.id]), parNom(collections.filter(x => x.ids.includes(c.id))).map(x => x.nom).join(', '), c.photo ? nomPhoto(c) : '']);
  }
  // Point-virgule et marque UTF-8 : s'ouvre correctement dans Excel en français.
  return '\ufeff' + lignes.map(l => l.map(cellule).join(';')).join('\r\n') + '\r\n';
}
function telecharger(blob, nom) {
  const a = h('a', { href: URL.createObjectURL(blob), download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function sauvegarder() {
  const donnees = { application: 'mes-laguiole', version: 2, champs, collections, couteaux: couteaux.map(c => ({ ...c, photo: c.photo ? nomPhoto(c) : null })) };
  const texte = s => new TextEncoder().encode(s);
  const zip = await Zip.creer([
    { nom: 'collection.csv', data: texte(faireCSV()) },
    { nom: 'sauvegarde.json', data: texte(JSON.stringify(donnees, null, 1)) },
    ...couteaux.filter(c => c.photo).map(c => ({ nom: nomPhoto(c), data: c.photo }))
  ]);
  telecharger(zip, `laguiole-sauvegarde-${dateFichier()}.zip`);
  reglages.derniereSauvegarde = Date.now(); await ecrireReglages();
  message('Sauvegarde placée dans « Téléchargements »'); afficher();
}
async function restaurer(fichier) {
  let donnees, nouveaux;
  try {
    const zip = await Zip.lire(fichier);
    donnees = JSON.parse(new TextDecoder().decode(await zip.get('sauvegarde.json')()));
    if (donnees.application !== 'mes-laguiole' || !Array.isArray(donnees.champs) || !Array.isArray(donnees.couteaux)) throw new Error('format');
    nouveaux = [];
    for (const c of donnees.couteaux) {
      nouveaux.push({ ...c, photo: c.photo ? new Blob([await zip.get(c.photo)()], { type: 'image/jpeg' }) : null });
    }
  } catch {
    message('Ce fichier n’est pas une sauvegarde valide. Rien n’a été modifié.'); return;
  }
  if (!await dialogue({ texte: `La sauvegarde contient ${nouveaux.length} couteau(x). Elle remplacera les ${couteaux.length} couteau(x) présents sur ce téléphone, ainsi que les collections et les caractéristiques.`, ok: 'Remplacer', danger: true })) return;
  try {
    await transaction(['couteaux', 'divers'], t => {
      t.objectStore('couteaux').clear();
      nouveaux.forEach(c => t.objectStore('couteaux').put(c));
      t.objectStore('divers').put(donnees.champs, 'champs');
      t.objectStore('divers').put(donnees.collections || [], 'collections');
    });
  } catch { message('Restauration impossible. Rien n’a été modifié.'); return; }
  couteaux = nouveaux; champs = donnees.champs; collections = donnees.collections || []; filtres = {}; recherche = '';
  message('Collection restaurée'); afficher();
}

/* ---------- Écran : menu ---------- */
function vueMenu() {
  entete('Menu');
  const choisir = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true, id: 'restauration', onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) restaurer(f); } });
  const date = reglages.derniereSauvegarde ? new Date(reglages.derniereSauvegarde).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'jamais';
  $('#main').append(
    h('div', { className: 'bloc pile' }, h('h2', {}, 'Sauvegarde'),
      h('span', { className: 'discret' }, `Dernière sauvegarde : ${date}`),
      bouton('Sauvegarder (CSV + photos)', sauvegarder, 'principal'),
      bouton('Exporter le CSV seul', () => { telecharger(new Blob([faireCSV()], { type: 'text/csv;charset=utf-8' }), `laguiole-${dateFichier()}.csv`); message('Fichier CSV placé dans « Téléchargements »'); }),
      bouton('Restaurer une sauvegarde', () => choisir.click()), choisir),
    h('div', { className: 'bloc pile' }, h('h2', {}, 'Caractéristiques'),
      bouton('Gérer les caractéristiques', () => aller('champs'))),
    h('div', { className: 'bloc pile' }, h('h2', {}, 'Taille du texte'),
      h('div', { className: 'rang' }, ['Normal', 'Grand', 'Très grand'].map((nom, i) => bouton(nom, async () => {
        reglages.taille = i + 1; document.documentElement.dataset.taille = i + 1;
        await ecrireReglages(); afficher();
      }, 'puce', { 'aria-pressed': String(reglages.taille === i + 1) })))));
}

/* ---------- Démarrage ---------- */
(async () => {
  try {
    db = await ouvrir();
    couteaux = await lireTout('couteaux');
    champs = await lireTout('divers', 'champs');
    if (!champs) { champs = structuredClone(DEPART); await ecrireChamps(); }
    collections = await lireTout('divers', 'collections') || [];
    Object.assign(reglages, await lireTout('divers', 'reglages'));
  } catch {
    $('#main').textContent = 'Impossible d’ouvrir la collection. Fermez puis rouvrez l’application. Ne désinstallez rien.';
    return;
  }
  document.documentElement.dataset.taille = reglages.taille;
  history.replaceState({ nom: 'liste', profondeur: 0 }, '');
  afficher();
  navigator.storage?.persist?.();
  // Pas de mise en cache sur l'ordinateur de développement : les modifications se voient tout de suite.
  if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) navigator.serviceWorker.register('sw.js');
})();
