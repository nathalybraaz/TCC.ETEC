const API = 'api/api.php';
const form = document.getElementById('addForm');
const itemsGrid = document.getElementById('itemsGrid');
const addMsg = document.getElementById('addMsg');

const selectors = {
  top: document.getElementById('tops-selector'),
  bottom: document.getElementById('bottoms-selector'),
  outer: document.getElementById('outer-selector'),
  shoes: document.getElementById('shoes-selector')
};

const savedLooksContainer = document.getElementById('savedLooks');
const searchInput = document.getElementById('searchInput');
const seasonFilter = document.getElementById('seasonFilter');
const onlyFavorites = document.getElementById('onlyFavorites');
const lookDisplay = document.getElementById('lookDisplay');
const saveLookBtn = document.getElementById('saveLookBtn');
const saveLookName = document.getElementById('saveLookName');
const themeToggle = document.getElementById('themeToggle');

let currentLook = { top: null, bottom: null, outer: null, shoes: null };
let allItems = [];

/* Theme toggle */
themeToggle?.addEventListener('click', () => {
  const root = document.documentElement;
  const isDark = root.getAttribute('data-theme') === 'dark';
  root.setAttribute('data-theme', isDark ? '' : 'dark');
});

/* Add item form */
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  addMsg.textContent = '';
  const formData = new FormData(form);

  try {
    const res = await fetch(`${API}?action=add_item`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (data.success) {
      addMsg.textContent = 'Peça adicionada com sucesso!';
      form.reset();
      fetchItems();
    } else {
      addMsg.textContent = 'Erro: ' + (data.error || 'desconhecido');
    }
  } catch (err) {
    console.error(err);
    addMsg.textContent = 'Erro ao enviar a peça.';
  }
});

/* Create card */
function createItemCard(item, isSelector = false) {
  const div = document.createElement('div');
  div.className = isSelector ? 'selector-card' : 'card';
  div.dataset.id = item.id;
  div.dataset.category = item.category;

  const imagePath = item.image_path && item.image_path.length ? item.image_path : 'https://via.placeholder.com/300x300?text=Sem+Foto';
  div.innerHTML = `
    <img src="${escapeHtml(imagePath)}" alt="${escapeHtml(item.name)}" loading="lazy">
    <strong>${escapeHtml(item.name)}</strong>
    <div class="meta">${escapeHtml(item.category)} • ${escapeHtml(item.color || 'N/A')}</div>
  `;

  if (!isSelector) {
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = '×';
    deleteBtn.title = 'Excluir peça';
    deleteBtn.onclick = (e) => { e.stopPropagation(); deleteItem(item.id); };
    div.appendChild(deleteBtn);

    const favBtn = document.createElement('button');
    favBtn.className = 'favorite-btn';
    favBtn.title = 'Favoritar';
    favBtn.textContent = item.favorite == 1 || item.favorite === '1' ? '★' : '☆';
    favBtn.onclick = async (e) => { e.stopPropagation(); await toggleFavorite(item.id); };
    div.appendChild(favBtn);
  }

  return div;
}

/* escape simple */
function escapeHtml(str) {
  if (str === undefined || str === null) return '';
  return String(str).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/* Fetch items */
async function fetchItems() {
  try {
    const res = await fetch(`${API}?action=get_items`);
    const items = await res.json();
    allItems = items;
    renderItems(items);
    renderSelectors(items);
  } catch (e) { console.error(e); }
}

/* Render main grid */
function renderItems(items) {
  itemsGrid.innerHTML = '';
  const filtered = applyFilters(items);
  filtered.forEach(it => itemsGrid.appendChild(createItemCard(it)));
}


/* Render selectors */
function renderSelectors(items) {
  Object.values(selectors).forEach(s => s.innerHTML = '');
  items.forEach(item => {
    const sel = selectors[item.category];
    if (sel) {
      const c = createItemCard(item, true);
      c.onclick = () => selectItem(c, item);
      sel.appendChild(c);
    }
  });
}

/* Filters */
function applyFilters(items) {
  const q = (searchInput?.value || '').trim().toLowerCase();
  const season = seasonFilter?.value || 'all';
  const favOnly = onlyFavorites?.checked;
  return items.filter(it => {
    if (favOnly && !(+it.favorite)) return false;
    if (season !== 'all' && it.season && it.season !== 'todas' && it.season !== season) return false;
    if (q) {
      const str = [it.name, it.tags, it.color].join(' ').toLowerCase();
      if (!str.includes(q)) return false;
    }
    return true;
  });
}

/* Select item to build look */
function selectItem(card, item) {
  const type = item.category;
  currentLook[type] = item;

  // highlight selected card
  document.querySelectorAll(`.selector-card[data-category="${type}"]`).forEach(c => c.classList.remove('selected'));
  card.classList.add('selected');

  // update display
  lookDisplay.innerHTML = '';
  let hasAny = false;
  ['top','bottom','outer','shoes'].forEach(k => {
    if (currentLook[k] && currentLook[k].image_path) {
      const img = document.createElement('img');
      img.src = currentLook[k].image_path;
      img.className = 'look-piece';
      lookDisplay.appendChild(img);
      hasAny = true;
    }
  });

  if (!hasAny) lookDisplay.innerHTML = '<p>Selecione uma peça de cada categoria para montar seu look.</p>';
  saveLookBtn.style.display = hasAny ? 'inline-block' : 'none';
}

/* Save look to server */
saveLookBtn?.addEventListener('click', async () => {
  const name = saveLookName.value.trim() || 'Look Salvo';
  const lookObj = {
    top: currentLook.top ? +currentLook.top.id : null,
    bottom: currentLook.bottom ? +currentLook.bottom.id : null,
    outer: currentLook.outer ? +currentLook.outer.id : null,
    shoes: currentLook.shoes ? +currentLook.shoes.id : null
  };
  try {
    const res = await fetch(`${API}?action=save_look`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, look: lookObj })
    });
    const data = await res.json();
    if (data.success) {
      alert('Look salvo com sucesso!');
      fetchLooks();
      saveLookName.value = '';
    } else alert('Erro ao salvar look: ' + (data.error || 'desconhecido'));
  } catch (e) { console.error(e); alert('Erro ao salvar look'); }
});

/* Render saved looks from server */
async function fetchLooks() {
  try {
    const res = await fetch(`${API}?action=get_looks`);
    const looks = await res.json();
    renderSavedLooks(looks);
  } catch (e) { console.error(e); }
}

function renderSavedLooks(looks) {
  savedLooksContainer.innerHTML = '';
  looks.forEach(s => {
    const div = document.createElement('div');
    div.className = 'saved-look-card';
    div.innerHTML = `<strong>${escapeHtml(s.name)}</strong>`;
    ['top','bottom','outer','shoes'].forEach(type => {
      const key = {
        top: ['top_image','top_name'],
        bottom: ['bottom_image','bottom_name'],
        outer: ['outer_image','outer_name'],
        shoes: ['shoes_image','shoes_name']
      }[type];
      const imgPath = s[key[0]];
      if (imgPath) {
        const img = document.createElement('img');
        img.src = imgPath;
        img.className = 'saved-look-piece';
        img.alt = s[key[1]] || '';
        div.appendChild(img);
      }
    });
    const del = document.createElement('button');
    del.className = 'delete-btn';
    del.textContent = '×';
    del.style.position = 'static';
    del.style.marginLeft = '8px';
    del.onclick = async () => {
      if (!confirm('Excluir look?')) return;
      const res = await fetch(API, { method:'POST', body: new URLSearchParams({ action:'delete_look', id: s.id }) });
      const d = await res.json();
      if (d.success) fetchLooks();
    };
    div.appendChild(del);
    savedLooksContainer.appendChild(div);
  });
}

/* Toggle favorite */
async function toggleFavorite(id) {
  try {
    const res = await fetch(API, {
      method: 'POST',
      body: new URLSearchParams({ action:'toggle_favorite', id })
    });
    const data = await res.json();
    if (data.success) fetchItems();
  } catch (e) { console.error(e); }
}

/* Delete item */
async function deleteItem(id) {
  if (!confirm('Deseja realmente excluir esta peça?')) return;
  try {
    const res = await fetch(API, {
      method: 'POST',
      body: new URLSearchParams({ action:'delete_item', id })
    });
    const data = await res.json();
    if (data.success) fetchItems();
  } catch (e) { console.error(e); }
}

/* AI generate (simples heurística) */
document.getElementById('btnGenerateLookAI')?.addEventListener('click', () => {
  const occasion = document.getElementById('occasion-selector').value;
  if (!occasion) return alert('Escolha uma ocasião');

  // usa allItems já carregado
  const look = generateLookAI(allItems, occasion);
  showLookAI(look);
});

function generateLookAI(items, occasion) {
  const mapping = {
    casual: { top:['camiseta','blusa','baby tee'], bottom:['jeans','short'], outer:['cardigã','casaco'], shoes:['chinelo','sandália', 'vans'] },
    trabalho: { top:['camisa','blusa social'], bottom:['alfaiataria'], outer:['blazer','cardigã'], shoes:['sapato','salto'] },
    festa: { top:['blusa','top elegante','chique'], bottom:['saia', 'cargo', 'baggy'], outer:['blazer','jaqueta'], shoes:['salto','sapato', 'hocks', 'vans'] },
    academia: { top:['camiseta','alcinha', 'blusa', 'academia'], bottom:['short','legging', 'moletom' ], outer:['frio'], shoes:['tênis'] }
  };
  let look = {};
  for (const type in selectors) {
    const keywords = mapping[occasion][type] || [];
    const candidates = items.filter(i => keywords.some(w => i.name.toLowerCase().includes(w.toLowerCase())));
    look[type] = candidates.length ? candidates[Math.floor(Math.random()*candidates.length)] : null;
  }
  return look;
}

function showLookAI(look) {
  lookDisplay.innerHTML = '';
  ['top','bottom','outer','shoes'].forEach(type => {
    if (look[type] && look[type].image_path) {
      const img = document.createElement('img');
      img.src = look[type].image_path;
      img.className = 'look-piece';
      lookDisplay.appendChild(img);
      currentLook[type] = look[type];
    } else {
      currentLook[type] = null;
    }
  });
  saveLookBtn.style.display = (currentLook.top || currentLook.bottom || currentLook.outer || currentLook.shoes) ? 'inline-block' : 'none';
}

/* Inits */
fetchItems();
fetchLooks();
