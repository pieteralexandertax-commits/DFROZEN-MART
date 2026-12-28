const STORAGE_KEY = 'dfrozen_mart_v2_data';

// --- Helpers ---
const formatRp = (num) => {
  const n = Number(num) || 0;
  const prefix = n < 0 ? '-Rp ' : 'Rp ';
  return prefix + Math.abs(Math.round(n)).toLocaleString('id-ID');
};

const todayISO = () => new Date().toISOString().slice(0, 10);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const showToast = (msg) => {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2800);
};

// --- Initial Sample Data ---
function getSampleData() {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d1 = `${y}-${m}-02`;
  const d2 = `${y}-${m}-05`;
  const d3 = `${y}-${m}-10`;

  return {
    settings: {
      namaToko: 'DFrozen Mart',
      pemilik: 'Pemilik UMKM',
      telepon: '0812-3456-7890',
      alamat: 'Jl. Contoh Usaha No. 1'
    },
    products: [
      { id: 'p1', nama: 'Nugget Ayam 500gr', kategori: 'Nugget & Olahan Ayam', satuan: 'Pack', stok: 25, minStok: 5, hargaBeli: 28000, hppTertinggi: 28000, hargaJual: 35000, batches: [{ qty: 25, harga: 28000 }] },
      { id: 'p2', nama: 'Sosis Sapi Bratwurst 500gr', kategori: 'Sosis & Bakso', satuan: 'Pack', stok: 18, minStok: 5, hargaBeli: 32000, hppTertinggi: 32000, hargaJual: 40000, batches: [{ qty: 18, harga: 32000 }] },
      { id: 'p3', nama: 'Dimsum Ayam Isi 15', kategori: 'Dimsum & Siomay', satuan: 'Pack', stok: 12, minStok: 5, hargaBeli: 22000, hppTertinggi: 22000, hargaJual: 30000, batches: [{ qty: 12, harga: 22000 }] },
      { id: 'p4', nama: 'Bakso Sapi Halus 500gr', kategori: 'Sosis & Bakso', satuan: 'Pack', stok: 4, minStok: 5, hargaBeli: 25000, hppTertinggi: 25000, hargaJual: 33000, batches: [{ qty: 4, harga: 25000 }] },
      { id: 'p5', nama: 'Kentang Goreng Shoestring 1kg', kategori: 'Kentang & Camilan', satuan: 'Pack', stok: 15, minStok: 5, hargaBeli: 26000, hppTertinggi: 26000, hargaJual: 34000, batches: [{ qty: 15, harga: 26000 }] }
    ],
    purchases: [
      {
        id: 'b1',
        tanggal: d1,
        supplier: 'Agen Fiesta Jaya',
        items: [{ productId: 'p1', productName: 'Nugget Ayam 500gr', qty: 30, harga: 28000, subtotal: 840000 }],
        total: 840000,
        catatan: 'Stok awal bulan'
      }
    ],
    sales: [
      {
        id: 'j1',
        tanggal: d2,
        pelanggan: 'Ibu Ani',
        items: [{ productId: 'p1', productName: 'Nugget Ayam 500gr', qty: 5, harga: 35000, subtotal: 175000, hppTotal: 140000 }],
        diskon: 0,
        total: 175000,
        hppTotal: 140000,
        labaKotor: 35000,
        metode: 'Tunai'
      }
    ],
    expenses: [
      { id: 'e1', tanggal: d2, kategori: 'Listrik & Air', nominal: 350000, keterangan: 'Token listrik freezer' },
      { id: 'e2', tanggal: d3, kategori: 'Kemasan & Ice Gel', nominal: 75000, keterangan: 'Plastik HD & ice gel pack' }
    ],
    adjustments: [],
    historicalPL: [],
    assets: [
      { id: 'a1', nama: 'Freezer Box 300L', tanggal: d1, harga: 4500000, residu: 500000, umurBulan: 60, catatKas: true },
      { id: 'a2', nama: 'Timbangan Digital & Sealer', tanggal: d1, harga: 600000, residu: 0, umurBulan: 24, catatKas: true }
    ]
  };
}

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!parsed.settings) parsed.settings = getSampleData().settings;
      if (!Array.isArray(parsed.adjustments)) parsed.adjustments = [];
      if (!Array.isArray(parsed.historicalPL)) parsed.historicalPL = [];
      // Ensure batches & hppTertinggi exist on products
      (parsed.products || []).forEach((p) => {
        if (p.hppTertinggi == null) p.hppTertinggi = p.hargaBeli || 0;
        if (!Array.isArray(p.batches)) p.batches = p.stok > 0 ? [{ qty: p.stok, harga: p.hargaBeli || 0 }] : [];
      });
      return parsed;
    }
  } catch (e) {
    console.error('Gagal memuat data:', e);
  }
  const sample = getSampleData();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sample));
  return sample;
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// --- FIFO HPP Consumption ---
function consumeStockFIFO(prod, qtyNeeded) {
  if (!Array.isArray(prod.batches) || prod.batches.length === 0) {
    prod.batches = prod.stok > 0 ? [{ qty: prod.stok, harga: prod.hargaBeli }] : [];
  }
  let remaining = qtyNeeded;
  let hppTotal = 0;
  while (remaining > 0 && prod.batches.length > 0) {
    const batch = prod.batches[0];
    const take = Math.min(remaining, batch.qty);
    hppTotal += take * batch.harga;
    batch.qty -= take;
    remaining -= take;
    if (batch.qty <= 0) prod.batches.shift();
  }
  if (remaining > 0) {
    hppTotal += remaining * prod.hargaBeli;
  }
  prod.stok = Math.max(0, prod.stok - qtyNeeded);
  return hppTotal;
}

// --- Asset Depreciation Helper ---
function calcAssetMetrics(asset, refDate = new Date()) {
  const penyusutanBulan = (asset.harga - (asset.residu || 0)) / asset.umurBulan;
  const acq = new Date(asset.tanggal);
  let monthsElapsed = (refDate.getFullYear() - acq.getFullYear()) * 12 + (refDate.getMonth() - acq.getMonth()) + 1;
  if (monthsElapsed < 0) monthsElapsed = 0;
  if (monthsElapsed > asset.umurBulan) monthsElapsed = asset.umurBulan;
  const akumulasi = penyusutanBulan * monthsElapsed;
  const nilaiBuku = Math.max(asset.residu || 0, asset.harga - akumulasi);
  return { penyusutanBulan, monthsElapsed, akumulasi, nilaiBuku };
}

function calcAssetDepreciationForMonth(asset, targetYear, targetMonthIdx) {
  const acq = new Date(asset.tanggal);
  const diffMonths = (targetYear - acq.getFullYear()) * 12 + (targetMonthIdx - acq.getMonth());
  if (diffMonths < 0 || diffMonths >= asset.umurBulan) return 0;
  return (asset.harga - (asset.residu || 0)) / asset.umurBulan;
}

// --- Navigation ---
const pageTitles = {
  dashboard: 'Dashboard Usaha',
  produk: 'Produk & Stok Frozen Food',
  pembelian: 'Pembelian (Stok Masuk)',
  penjualan: 'Penjualan (Stok Keluar)',
  biaya: 'Biaya Usaha Lainnya',
  aset: 'Aset Tetap & Penyusutan',
  hutang_piutang: 'Hutang & Piutang Usaha',
  penyesuaian: 'Penyesuaian Pendapatan, Biaya & Stok',
  darurat: 'Input Darurat Laba Rugi Tahun Sebelumnya',
  reset: 'Reset Data Aplikasi',
  kalkulator: 'Kalkulator Harga Jual & E-Commerce',
  laporan: 'Laporan Keuangan',
  ekspor_impor: 'Ekspor & Impor Data (CSV)',
  pengaturan: 'Pengaturan Toko'
};

document.getElementById('navMenu').addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-item');
  if (!btn) return;
  const tab = btn.dataset.tab;
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.tab-section').forEach((s) => s.classList.remove('active'));
  document.getElementById(`tab-${tab}`).classList.add('active');
  document.getElementById('pageTitle').textContent = pageTitles[tab] || state.settings.namaToko;
  document.getElementById('sidebar').classList.remove('open');
  renderAll();
});

document.getElementById('menuToggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});

// --- Render All ---
function renderAll() {
  applySettingsUI();
  renderDashboard();
  renderProduk();
  renderPembelian();
  renderPenjualan();
  renderBiaya();
  renderAset();
  renderHutangPiutang();
  renderPenyesuaian();
  renderDarurat();
  renderKalkulator();
  renderLaporan();
}

function applySettingsUI() {
  const s = state.settings || {};
  const brandTitle = document.querySelector('.brand h1');
  if (brandTitle) brandTitle.textContent = s.namaToko || 'DFrozen Mart';
  document.getElementById('setNamaToko').value = s.namaToko || '';
  document.getElementById('setPemilik').value = s.pemilik || '';
  document.getElementById('setTelepon').value = s.telepon || '';
  document.getElementById('setAlamat').value = s.alamat || '';
}

// --- Dashboard ---
function renderDashboard() {
  const totalMasuk = state.sales
    .filter((x) => x.metode !== 'Piutang' || x.lunas)
    .reduce((s, x) => s + x.total, 0);
  const totalBeli = state.purchases
    .filter((x) => x.metode !== 'Hutang' || x.lunas)
    .reduce((s, x) => s + x.total, 0);
  const totalBiaya = state.expenses.reduce((s, x) => s + x.nominal, 0);
  const totalAsetKas = state.assets.filter((a) => a.catatKas !== false).reduce((s, a) => s + a.harga, 0);

  const adjPendapatan = (state.adjustments || [])
    .filter((a) => a.jenis === 'pendapatan')
    .reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const adjBiaya = (state.adjustments || [])
    .filter((a) => a.jenis === 'biaya')
    .reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const adjModal = (state.adjustments || [])
    .filter((a) => a.jenis === 'modal')
    .reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const adjKoreksi = (state.adjustments || [])
    .filter((a) => a.jenis === 'koreksi')
    .reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);

  const saldoKas = totalMasuk + adjPendapatan + adjModal + adjKoreksi - totalBeli - totalBiaya - adjBiaya - totalAsetKas;

  const nilaiStok = state.products.reduce((s, p) => {
    if (Array.isArray(p.batches) && p.batches.length > 0) {
      return s + p.batches.reduce((bs, b) => bs + b.qty * b.harga, 0);
    }
    return s + p.stok * p.hargaBeli;
  }, 0);
  const lowStockList = state.products.filter((p) => p.stok <= p.minStok);

  const totalHpp = state.sales.reduce((s, x) => s + x.hppTotal, 0);
  const totalPenyusutan = state.assets.reduce((s, a) => s + calcAssetMetrics(a).akumulasi, 0);
  const labaBersih = totalMasuk - totalHpp - totalBiaya - totalPenyusutan;

  document.getElementById('kpiKas').textContent = formatRp(saldoKas);
  document.getElementById('kpiKas').className = 'kpi-value ' + (saldoKas >= 0 ? 'text-green' : 'text-red');
  document.getElementById('kpiNilaiStok').textContent = formatRp(nilaiStok);
  document.getElementById('kpiTotalSku').textContent = `${state.products.length} SKU produk`;
  document.getElementById('kpiLabaBersih').textContent = formatRp(labaBersih);
  document.getElementById('kpiLabaBersih').className = 'kpi-value ' + (labaBersih >= 0 ? 'text-green' : 'text-red');
  document.getElementById('kpiStokMenipis').textContent = lowStockList.length;

  const adjCashNet = adjPendapatan + adjModal + adjKoreksi - adjBiaya;
  document.getElementById('dashboardCashSummary').innerHTML = `
    <div class="summary-row"><span>Pemasukan Penjualan</span><strong class="text-green">+ ${formatRp(totalMasuk)}</strong></div>
    <div class="summary-row"><span>Pembelian Stok (Supplier)</span><strong class="text-red">- ${formatRp(totalBeli)}</strong></div>
    <div class="summary-row"><span>Biaya Usaha Lainnya</span><strong class="text-red">- ${formatRp(totalBiaya)}</strong></div>
    <div class="summary-row"><span>Pembelian Aset Tetap</span><strong class="text-red">- ${formatRp(totalAsetKas)}</strong></div>
    ${adjCashNet !== 0 ? `<div class="summary-row"><span>Penyesuaian Modal &amp; Koreksi Kas</span><strong class="${adjCashNet >= 0 ? 'text-green' : 'text-red'}">${adjCashNet >= 0 ? '+' : '-'} ${formatRp(Math.abs(adjCashNet))}</strong></div>` : ''}
    <div class="summary-row total"><span>Saldo Kas Usaha</span><span>${formatRp(saldoKas)}</span></div>
  `;

  const lowEl = document.getElementById('dashboardLowStock');
  if (lowStockList.length === 0) {
    lowEl.innerHTML = '<p class="help-text">Semua stok produk dalam kondisi aman.</p>';
  } else {
    lowEl.innerHTML = lowStockList
      .map((p) => `<div class="summary-row"><span>${p.nama}</span><span class="badge badge-amber">Sisa ${p.stok} ${p.satuan}</span></div>`)
      .join('');
  }

  const recent = [
    ...state.sales.map((x) => ({
      tanggal: x.tanggal,
      jenis: 'Penjualan',
      badge: 'badge-success',
      ket: x.items ? x.items.map((i) => `${i.productName} (${i.qty})`).join(', ') : `${x.productName} (${x.qty})`,
      nominal: x.total,
      sign: '+'
    })),
    ...state.purchases.map((x) => ({
      tanggal: x.tanggal,
      jenis: 'Pembelian',
      badge: 'badge-info',
      ket: x.items ? x.items.map((i) => `${i.productName} (${i.qty})`).join(', ') : `${x.productName} (${x.qty})`,
      nominal: x.total,
      sign: '-'
    })),
    ...state.expenses.map((x) => ({
      tanggal: x.tanggal,
      jenis: 'Biaya',
      badge: 'badge-danger',
      ket: `${x.kategori}: ${x.keterangan}`,
      nominal: x.nominal,
      sign: '-'
    }))
  ]
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    .slice(0, 6);

  document.getElementById('dashboardRecentTx').innerHTML = recent.length
    ? recent
        .map(
          (r) => `<tr>
          <td>${r.tanggal}</td>
          <td><span class="badge ${r.badge}">${r.jenis}</span></td>
          <td>${r.ket}</td>
          <td class="text-right ${r.sign === '+' ? 'text-green' : 'text-red'}">${r.sign} ${formatRp(r.nominal)}</td>
        </tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="text-center">Belum ada transaksi.</td></tr>';
}

// --- Produk & Stok ---
function renderProduk() {
  const q = (document.getElementById('searchProduk').value || '').toLowerCase();
  const filtered = state.products.filter(
    (p) => p.nama.toLowerCase().includes(q) || p.kategori.toLowerCase().includes(q)
  );
  const tbody = document.getElementById('tableProduk');
  tbody.innerHTML = filtered.length
    ? filtered
        .map((p) => {
          const isLow = p.stok <= p.minStok;
          const nilaiStok = Array.isArray(p.batches) && p.batches.length
            ? p.batches.reduce((s, b) => s + b.qty * b.harga, 0)
            : p.stok * p.hargaBeli;
          return `<tr>
            <td><strong>${p.nama}</strong></td>
            <td>${p.kategori}</td>
            <td>${p.satuan}</td>
            <td class="text-right"><span class="badge ${isLow ? 'badge-amber' : 'badge-success'}">${p.stok}</span></td>
            <td class="text-right">${formatRp(p.hppTertinggi || p.hargaBeli)}</td>
            <td class="text-right">${formatRp(p.hargaJual)}</td>
            <td class="text-right">${formatRp(nilaiStok)}</td>
            <td class="text-center">
              <button class="btn-icon-edit" onclick="editProduk('${p.id}')">Edit</button>
              <button class="btn-icon-del" onclick="deleteProduk('${p.id}')">Hapus</button>
            </td>
          </tr>`;
        })
        .join('')
    : '<tr><td colspan="8" class="text-center">Produk tidak ditemukan.</td></tr>';
}

document.getElementById('searchProduk').addEventListener('input', renderProduk);

document.getElementById('btnResetHpp').addEventListener('click', () => {
  if (!confirm('Reset semua HPP / Harga Beli produk menjadi 0? Nilai akan terhitung kembali saat terjadi pembelian atau penjualan.')) return;
  state.products.forEach((p) => {
    p.hargaBeli = 0;
    p.hppTertinggi = 0;
    if (Array.isArray(p.batches)) {
      p.batches.forEach((b) => {
        b.harga = 0;
      });
    }
  });
  saveState();
  renderAll();
  showToast('Semua HPP / Harga Beli produk berhasil direset ke 0');
});

const modalProduk = document.getElementById('modalProduk');
document.getElementById('btnTambahProduk').addEventListener('click', () => {
  document.getElementById('modalProdukTitle').textContent = 'Tambah Produk Baru';
  document.getElementById('formProduk').reset();
  document.getElementById('prodId').value = '';
  modalProduk.classList.add('open');
});
document.getElementById('closeModalProduk').addEventListener('click', () => modalProduk.classList.remove('open'));
document.getElementById('cancelModalProduk').addEventListener('click', () => modalProduk.classList.remove('open'));

document.getElementById('formProduk').addEventListener('submit', (e) => {
  e.preventDefault();
  const id = document.getElementById('prodId').value;
  const stok = Number(document.getElementById('prodStok').value) || 0;
  const hargaBeli = Number(document.getElementById('prodHargaBeli').value) || 0;
  const existing = id ? state.products.find((p) => p.id === id) : null;

  const data = {
    id: id || uid(),
    nama: document.getElementById('prodNama').value.trim(),
    kategori: document.getElementById('prodKategori').value,
    satuan: document.getElementById('prodSatuan').value.trim() || 'Pack',
    stok,
    minStok: Number(document.getElementById('prodMinStok').value) || 0,
    hargaBeli,
    hppTertinggi: existing ? Math.max(existing.hppTertinggi || 0, hargaBeli) : hargaBeli,
    hargaJual: Number(document.getElementById('prodHargaJual').value) || 0,
    batches: existing && existing.batches ? existing.batches : stok > 0 ? [{ qty: stok, harga: hargaBeli }] : []
  };

  if (id) {
    const idx = state.products.findIndex((p) => p.id === id);
    if (idx !== -1) state.products[idx] = data;
    showToast('Produk berhasil diperbarui');
  } else {
    state.products.push(data);
    showToast('Produk baru ditambahkan');
  }
  saveState();
  modalProduk.classList.remove('open');
  renderAll();
});

window.editProduk = (id) => {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  document.getElementById('modalProdukTitle').textContent = 'Edit Produk';
  document.getElementById('prodId').value = p.id;
  document.getElementById('prodNama').value = p.nama;
  document.getElementById('prodKategori').value = p.kategori;
  document.getElementById('prodSatuan').value = p.satuan;
  document.getElementById('prodStok').value = p.stok;
  document.getElementById('prodMinStok').value = p.minStok;
  document.getElementById('prodHargaBeli').value = p.hargaBeli;
  document.getElementById('prodHargaJual').value = p.hargaJual;
  modalProduk.classList.add('open');
};

window.deleteProduk = (id) => {
  if (!confirm('Hapus produk ini?')) return;
  state.products = state.products.filter((p) => p.id !== id);
  saveState();
  renderAll();
  showToast('Produk dihapus');
};

// --- Multi-Item Rows for Pembelian & Penjualan ---
function createItemRow(type) {
  const row = document.createElement('div');
  row.className = 'item-row';
  const opts = state.products
    .map((p) => `<option value="${p.id}">${p.nama} (Stok: ${p.stok})</option>`)
    .join('');

  row.innerHTML = `
    <select class="row-prod" required>${opts || '<option value="">-- Kosong --</option>'}</select>
    <input type="number" class="row-qty" min="1" step="1" value="1" required placeholder="Qty" />
    <input type="number" class="row-harga" min="0" step="100" required placeholder="Harga" />
    <button type="button" class="btn-icon-del row-del" title="Hapus baris">&times;</button>
  `;

  const sel = row.querySelector('.row-prod');
  const hargaInput = row.querySelector('.row-harga');
  const qtyInput = row.querySelector('.row-qty');

  const syncPrice = () => {
    const p = state.products.find((x) => x.id === sel.value);
    if (p) {
      hargaInput.value = type === 'beli' ? p.hargaBeli : p.hargaJual;
    }
    if (type === 'beli') updateBeliTotal();
    else updateJualTotal();
  };

  sel.addEventListener('change', syncPrice);
  qtyInput.addEventListener('input', () => (type === 'beli' ? updateBeliTotal() : updateJualTotal()));
  hargaInput.addEventListener('input', () => (type === 'beli' ? updateBeliTotal() : updateJualTotal()));
  row.querySelector('.row-del').addEventListener('click', () => {
    const container = row.parentElement;
    if (container.children.length > 1) {
      row.remove();
      if (type === 'beli') updateBeliTotal();
      else updateJualTotal();
    }
  });

  syncPrice();
  return row;
}

function updateBeliTotal() {
  let total = 0;
  document.querySelectorAll('#beliItemsContainer .item-row').forEach((r) => {
    const q = Number(r.querySelector('.row-qty').value) || 0;
    const h = Number(r.querySelector('.row-harga').value) || 0;
    total += q * h;
  });
  document.getElementById('beliTotalPreview').textContent = formatRp(total);
}

function updateJualTotal() {
  let total = 0;
  document.querySelectorAll('#jualItemsContainer .item-row').forEach((r) => {
    const q = Number(r.querySelector('.row-qty').value) || 0;
    const h = Number(r.querySelector('.row-harga').value) || 0;
    total += q * h;
  });
  const diskon = Number(document.getElementById('jualDiskon').value) || 0;
  document.getElementById('jualTotalPreview').textContent = formatRp(Math.max(0, total - diskon));
}

document.getElementById('btnAddBeliRow').addEventListener('click', () => {
  document.getElementById('beliItemsContainer').appendChild(createItemRow('beli'));
  updateBeliTotal();
});

document.getElementById('btnAddJualRow').addEventListener('click', () => {
  document.getElementById('jualItemsContainer').appendChild(createItemRow('jual'));
  updateJualTotal();
});

document.getElementById('jualDiskon').addEventListener('input', updateJualTotal);

// --- Pembelian ---
document.getElementById('formPembelian').addEventListener('submit', (e) => {
  e.preventDefault();
  const rows = [...document.querySelectorAll('#beliItemsContainer .item-row')];
  if (rows.length === 0) return;

  const items = [];
  let grandTotal = 0;

  for (const r of rows) {
    const productId = r.querySelector('.row-prod').value;
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return alert('Pilih produk yang valid.');
    const qty = Number(r.querySelector('.row-qty').value) || 0;
    const harga = Number(r.querySelector('.row-harga').value) || 0;
    const subtotal = qty * harga;
    grandTotal += subtotal;
    items.push({ productId: prod.id, productName: prod.nama, qty, harga, subtotal });
  }

  // Apply stock, batch, and highest HPP
  items.forEach((it) => {
    const prod = state.products.find((p) => p.id === it.productId);
    prod.stok += it.qty;
    prod.hargaBeli = it.harga;
    prod.hppTertinggi = Math.max(prod.hppTertinggi || 0, it.harga);
    if (!Array.isArray(prod.batches)) prod.batches = [];
    prod.batches.push({ qty: it.qty, harga: it.harga });
  });

  const metode = document.getElementById('beliMetode').value;
  state.purchases.unshift({
    id: uid(),
    tanggal: document.getElementById('beliTanggal').value,
    supplier: document.getElementById('beliSupplier').value.trim(),
    items,
    total: grandTotal,
    metode,
    lunas: metode !== 'Hutang',
    catatan: document.getElementById('beliCatatan').value.trim()
  });

  saveState();
  e.target.reset();
  document.getElementById('beliTanggal').value = todayISO();
  document.getElementById('beliItemsContainer').innerHTML = '';
  document.getElementById('beliItemsContainer').appendChild(createItemRow('beli'));
  renderAll();
  showToast('Pembelian multi-produk disimpan & stok bertambah');
});

function renderPembelian() {
  const tbody = document.getElementById('tablePembelian');
  tbody.innerHTML = state.purchases.length
    ? state.purchases
        .map((b) => {
          const itemText = b.items ? b.items.map((i) => `${i.productName} (${i.qty})`).join(', ') : `${b.productName} (${b.qty})`;
          const totalQty = b.items ? b.items.reduce((s, i) => s + i.qty, 0) : b.qty;
          return `<tr>
            <td>${b.tanggal}</td>
            <td>${b.supplier}</td>
            <td>${itemText}</td>
            <td class="text-right">${totalQty}</td>
            <td class="text-right">${formatRp(b.total)}</td>
            <td class="text-center"><button class="btn-icon-del" onclick="deletePembelian('${b.id}')">Hapus</button></td>
          </tr>`;
        })
        .join('')
    : '<tr><td colspan="6" class="text-center">Belum ada data pembelian.</td></tr>';
}

window.deletePembelian = (id) => {
  if (!confirm('Hapus catatan pembelian ini? Stok produk akan dikurangi kembali.')) return;
  const idx = state.purchases.findIndex((b) => b.id === id);
  if (idx === -1) return;
  const b = state.purchases[idx];
  const list = b.items || [{ productId: b.productId, qty: b.qty }];
  list.forEach((it) => {
    const prod = state.products.find((p) => p.id === it.productId);
    if (prod) prod.stok = Math.max(0, prod.stok - it.qty);
  });
  state.purchases.splice(idx, 1);
  saveState();
  renderAll();
  showToast('Pembelian dihapus');
};

// --- Penjualan ---
document.getElementById('formPenjualan').addEventListener('submit', (e) => {
  e.preventDefault();
  const rows = [...document.querySelectorAll('#jualItemsContainer .item-row')];
  if (rows.length === 0) return;

  // Validate stock first
  const qtyByProd = {};
  for (const r of rows) {
    const productId = r.querySelector('.row-prod').value;
    const qty = Number(r.querySelector('.row-qty').value) || 0;
    qtyByProd[productId] = (qtyByProd[productId] || 0) + qty;
  }
  for (const [pid, totalQty] of Object.entries(qtyByProd)) {
    const prod = state.products.find((p) => p.id === pid);
    if (!prod) return alert('Pilih produk yang valid.');
    if (totalQty > prod.stok) {
      return alert(`Stok tidak mencukupi untuk ${prod.nama}! Sisa stok: ${prod.stok} ${prod.satuan}`);
    }
  }

  const items = [];
  let subtotalSum = 0;
  let hppSum = 0;

  for (const r of rows) {
    const productId = r.querySelector('.row-prod').value;
    const prod = state.products.find((p) => p.id === productId);
    const qty = Number(r.querySelector('.row-qty').value) || 0;
    const harga = Number(r.querySelector('.row-harga').value) || 0;
    const subtotal = qty * harga;
    const hppTotal = consumeStockFIFO(prod, qty);
    subtotalSum += subtotal;
    hppSum += hppTotal;
    items.push({ productId: prod.id, productName: prod.nama, qty, harga, subtotal, hppTotal });
  }

  const diskon = Number(document.getElementById('jualDiskon').value) || 0;
  const total = Math.max(0, subtotalSum - diskon);
  const labaKotor = total - hppSum;

  const metode = document.getElementById('jualMetode').value;
  state.sales.unshift({
    id: uid(),
    tanggal: document.getElementById('jualTanggal').value,
    pelanggan: document.getElementById('jualPelanggan').value.trim() || 'Umum',
    items,
    diskon,
    total,
    hppTotal: hppSum,
    labaKotor,
    metode,
    lunas: metode !== 'Piutang'
  });

  saveState();
  e.target.reset();
  document.getElementById('jualTanggal').value = todayISO();
  document.getElementById('jualItemsContainer').innerHTML = '';
  document.getElementById('jualItemsContainer').appendChild(createItemRow('jual'));
  renderAll();
  showToast('Penjualan disimpan & stok berkurang (FIFO)');
});

function renderPenjualan() {
  const tbody = document.getElementById('tablePenjualan');
  tbody.innerHTML = state.sales.length
    ? state.sales
        .map((j) => {
          const itemText = j.items ? j.items.map((i) => `${i.productName} (${i.qty})`).join(', ') : `${j.productName} (${j.qty})`;
          const totalQty = j.items ? j.items.reduce((s, i) => s + i.qty, 0) : j.qty;
          return `<tr>
            <td>${j.tanggal}</td>
            <td>${j.pelanggan}</td>
            <td>${itemText}</td>
            <td class="text-right">${totalQty}</td>
            <td class="text-right">${formatRp(j.total)}</td>
            <td class="text-right text-green">${formatRp(j.labaKotor)}</td>
            <td class="text-center"><button class="btn-icon-del" onclick="deletePenjualan('${j.id}')">Hapus</button></td>
          </tr>`;
        })
        .join('')
    : '<tr><td colspan="7" class="text-center">Belum ada data penjualan.</td></tr>';
}

window.deletePenjualan = (id) => {
  if (!confirm('Hapus catatan penjualan ini? Stok produk akan dikembalikan.')) return;
  const idx = state.sales.findIndex((j) => j.id === id);
  if (idx === -1) return;
  const j = state.sales[idx];
  const list = j.items || [{ productId: j.productId, qty: j.qty, hppTotal: j.hppTotal }];
  list.forEach((it) => {
    const prod = state.products.find((p) => p.id === it.productId);
    if (prod) {
      prod.stok += it.qty;
      const unitHpp = it.qty > 0 ? Math.round((it.hppTotal || prod.hargaBeli * it.qty) / it.qty) : prod.hargaBeli;
      if (!Array.isArray(prod.batches)) prod.batches = [];
      prod.batches.unshift({ qty: it.qty, harga: unitHpp });
    }
  });
  state.sales.splice(idx, 1);
  saveState();
  renderAll();
  showToast('Penjualan dihapus');
};

// --- Biaya Usaha Lainnya ---
document.getElementById('formBiaya').addEventListener('submit', (e) => {
  e.preventDefault();
  state.expenses.unshift({
    id: uid(),
    tanggal: document.getElementById('biayaTanggal').value,
    kategori: document.getElementById('biayaKategori').value,
    nominal: Number(document.getElementById('biayaNominal').value) || 0,
    keterangan: document.getElementById('biayaKeterangan').value.trim()
  });
  saveState();
  e.target.reset();
  document.getElementById('biayaTanggal').value = todayISO();
  renderAll();
  showToast('Biaya usaha dicatat');
});

function renderBiaya() {
  const tbody = document.getElementById('tableBiaya');
  tbody.innerHTML = state.expenses.length
    ? state.expenses
        .map(
          (ex) => `<tr>
          <td>${ex.tanggal}</td>
          <td><span class="badge badge-info">${ex.kategori}</span></td>
          <td>${ex.keterangan}</td>
          <td class="text-right text-red">${formatRp(ex.nominal)}</td>
          <td class="text-center"><button class="btn-icon-del" onclick="deleteBiaya('${ex.id}')">Hapus</button></td>
        </tr>`
        )
        .join('')
    : '<tr><td colspan="5" class="text-center">Belum ada biaya usaha.</td></tr>';
}

window.deleteBiaya = (id) => {
  if (!confirm('Hapus catatan biaya ini?')) return;
  state.expenses = state.expenses.filter((e) => e.id !== id);
  saveState();
  renderAll();
  showToast('Biaya dihapus');
};

// --- Aset & Penyusutan ---
function updateAsetPreview() {
  const harga = Number(document.getElementById('asetHarga').value) || 0;
  const umur = Number(document.getElementById('asetUmur').value) || 1;
  const perBulan = Math.max(0, harga / umur);
  document.getElementById('asetPenyusutanPreview').textContent = formatRp(perBulan);
}

['asetHarga', 'asetUmur'].forEach((id) =>
  document.getElementById(id).addEventListener('input', updateAsetPreview)
);

document.getElementById('formAset').addEventListener('submit', (e) => {
  e.preventDefault();
  state.assets.unshift({
    id: uid(),
    nama: document.getElementById('asetNama').value.trim(),
    tanggal: document.getElementById('asetTanggal').value,
    harga: Number(document.getElementById('asetHarga').value) || 0,
    residu: 0,
    umurBulan: Number(document.getElementById('asetUmur').value) || 12,
    catatKas: document.getElementById('asetCatatKas').checked
  });
  saveState();
  e.target.reset();
  document.getElementById('asetTanggal').value = todayISO();
  document.getElementById('asetUmur').value = 60;
  document.getElementById('asetCatatKas').checked = true;
  updateAsetPreview();
  renderAll();
  showToast('Aset tetap berhasil ditambahkan');
});

function renderAset() {
  const tbody = document.getElementById('tableAset');
  tbody.innerHTML = state.assets.length
    ? state.assets
        .map((a) => {
          const m = calcAssetMetrics(a);
          return `<tr>
            <td><strong>${a.nama}</strong></td>
            <td>${a.tanggal}</td>
            <td class="text-right">${formatRp(a.harga)}</td>
            <td class="text-right">${formatRp(m.penyusutanBulan)}</td>
            <td class="text-right text-amber">${formatRp(m.akumulasi)}</td>
            <td class="text-right text-blue">${formatRp(m.nilaiBuku)}</td>
            <td class="text-center"><button class="btn-icon-del" onclick="deleteAset('${a.id}')">Hapus</button></td>
          </tr>`;
        })
        .join('')
    : '<tr><td colspan="7" class="text-center">Belum ada aset tetap.</td></tr>';
}

window.deleteAset = (id) => {
  if (!confirm('Hapus aset ini?')) return;
  state.assets = state.assets.filter((a) => a.id !== id);
  saveState();
  renderAll();
  showToast('Aset dihapus');
};

// --- Kalkulator Harga Jual & E-Commerce ---
function renderKalkulator() {
  const defaultMarginPct = Number(document.getElementById('calcMarginPct').value) || 0;
  const defaultEcomPct = Number(document.getElementById('calcEcomFeePct').value) || 0;

  const tbody = document.getElementById('tableKalkulator');
  tbody.innerHTML = state.products
    .map((p) => {
      const hppBase = p.hppTertinggi || p.hargaBeli || 0;
      const pctToko = p.marginPct != null ? p.marginPct : defaultMarginPct;
      const pctEcom = p.ecomPct != null ? p.ecomPct : defaultEcomPct;
      const hargaToko = Math.round(hppBase * (1 + pctToko / 100));
      const hargaEcom = Math.round(hargaToko * (1 + pctEcom / 100));
      return `<tr>
        <td><strong>${p.nama}</strong></td>
        <td class="text-right">${formatRp(hppBase)}</td>
        <td class="text-center">
          <input type="number" min="0" step="1" value="${pctToko}"
            style="width:72px;padding:5px 8px;border:1px solid var(--border);border-radius:6px;text-align:right;"
            onchange="updateProdMargin('${p.id}', this.value)" /> %
        </td>
        <td class="text-right text-blue"><strong>${formatRp(hargaToko)}</strong></td>
        <td class="text-center">
          <input type="number" min="0" step="1" value="${pctEcom}"
            style="width:72px;padding:5px 8px;border:1px solid var(--border);border-radius:6px;text-align:right;"
            onchange="updateProdEcomPct('${p.id}', this.value)" /> %
        </td>
        <td class="text-right text-green"><strong>${formatRp(hargaEcom)}</strong></td>
        <td class="text-center">
          <button class="btn btn-outline btn-sm" onclick="terapkanHarga('${p.id}', ${hargaToko})">Pakai Harga Toko</button>
        </td>
      </tr>`;
    })
    .join('');
}

window.updateProdMargin = (id, val) => {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  p.marginPct = Number(val) || 0;
  saveState();
  renderKalkulator();
};

window.updateProdEcomPct = (id, val) => {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  p.ecomPct = Number(val) || 0;
  saveState();
  renderKalkulator();
};

['calcMarginPct', 'calcEcomFeePct', 'calcPackingRp'].forEach((id) =>
  document.getElementById(id).addEventListener('input', renderKalkulator)
);

window.terapkanHarga = (id, hargaBaru) => {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  p.hargaJual = hargaBaru;
  saveState();
  renderAll();
  showToast(`Harga jual ${p.nama} diperbarui ke ${formatRp(hargaBaru)}`);
};

// --- Hutang & Piutang ---
function renderHutangPiutang() {
  const hutangList = state.purchases.filter((p) => p.metode === 'Hutang');
  const piutangList = state.sales.filter((s) => s.metode === 'Piutang');

  const totalHutang = hutangList.filter((h) => !h.lunas).reduce((s, h) => s + h.total, 0);
  const totalPiutang = piutangList.filter((p) => !p.lunas).reduce((s, p) => s + p.total, 0);

  document.getElementById('kpiTotalHutang').textContent = formatRp(totalHutang);
  document.getElementById('kpiTotalPiutang').textContent = formatRp(totalPiutang);

  document.getElementById('tableHutang').innerHTML = hutangList.length
    ? hutangList
        .map(
          (h) => `<tr>
          <td>${h.tanggal}</td>
          <td>${h.supplier}</td>
          <td class="text-right">${formatRp(h.total)}</td>
          <td><span class="badge ${h.lunas ? 'badge-success' : 'badge-danger'}">${h.lunas ? 'Lunas' : 'Belum Lunas'}</span></td>
          <td class="text-center">
            ${h.lunas ? '-' : `<button class="btn btn-primary btn-sm" onclick="lunasiHutang('${h.id}')">Lunasi</button>`}
          </td>
        </tr>`
        )
        .join('')
    : '<tr><td colspan="5" class="text-center">Tidak ada data hutang.</td></tr>';

  document.getElementById('tablePiutang').innerHTML = piutangList.length
    ? piutangList
        .map(
          (p) => `<tr>
          <td>${p.tanggal}</td>
          <td>${p.pelanggan}</td>
          <td class="text-right">${formatRp(p.total)}</td>
          <td><span class="badge ${p.lunas ? 'badge-success' : 'badge-amber'}">${p.lunas ? 'Lunas' : 'Belum Lunas'}</span></td>
          <td class="text-center">
            ${p.lunas ? '-' : `<button class="btn btn-success btn-sm" onclick="lunasiPiutang('${p.id}')">Terima Bayar</button>`}
          </td>
        </tr>`
        )
        .join('')
    : '<tr><td colspan="5" class="text-center">Tidak ada data piutang.</td></tr>';
}

window.lunasiHutang = (id) => {
  const p = state.purchases.find((x) => x.id === id);
  if (!p) return;
  p.lunas = true;
  p.tglLunas = todayISO();
  saveState();
  renderAll();
  showToast('Hutang berhasil dilunasi & kas berkurang');
};

window.lunasiPiutang = (id) => {
  const s = state.sales.find((x) => x.id === id);
  if (!s) return;
  s.lunas = true;
  s.tglLunas = todayISO();
  saveState();
  renderAll();
  showToast('Piutang diterima & kas bertambah');
};

// --- Penyesuaian (Pendapatan, Biaya, Stok) ---
document.getElementById('adjJenis').addEventListener('change', (e) => {
  const isStok = e.target.value === 'stok';
  document.getElementById('adjProdukGroup').style.display = isStok ? 'flex' : 'none';
  document.getElementById('adjNilaiLabel').textContent = isStok ? 'Jumlah Qty' : 'Nominal (Rp)';
});

document.getElementById('formPenyesuaian').addEventListener('submit', (e) => {
  e.preventDefault();
  const jenis = document.getElementById('adjJenis').value;
  const arah = document.getElementById('adjArah').value;
  const nilai = Number(document.getElementById('adjNilai').value) || 0;
  let productId = null;
  let productName = '';

  if (jenis === 'stok') {
    productId = document.getElementById('adjProduk').value;
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return alert('Pilih produk terlebih dahulu.');
    productName = prod.nama;
    if (arah === 'tambah') {
      prod.stok += nilai;
      if (!Array.isArray(prod.batches)) prod.batches = [];
      prod.batches.push({ qty: nilai, harga: prod.hargaBeli });
    } else {
      consumeStockFIFO(prod, Math.min(prod.stok, nilai));
    }
  }

  state.adjustments.unshift({
    id: uid(),
    tanggal: document.getElementById('adjTanggal').value,
    jenis,
    arah,
    nilai,
    productId,
    productName,
    keterangan: document.getElementById('adjKeterangan').value.trim()
  });

  saveState();
  e.target.reset();
  document.getElementById('adjTanggal').value = todayISO();
  document.getElementById('adjProdukGroup').style.display = 'none';
  renderAll();
  showToast('Penyesuaian berhasil disimpan');
});

function renderPenyesuaian() {
  const sel = document.getElementById('adjProduk');
  if (sel) {
    sel.innerHTML = state.products.map((p) => `<option value="${p.id}">${p.nama} (Stok: ${p.stok})</option>`).join('');
  }
  const tbody = document.getElementById('tablePenyesuaian');
  tbody.innerHTML = (state.adjustments || []).length
    ? state.adjustments
        .map((a) => {
          const sign = a.arah === 'tambah' ? '+' : '-';
          const valText = a.jenis === 'stok' ? `${sign} ${a.nilai} (${a.productName})` : `${sign} ${formatRp(a.nilai)}`;
          return `<tr>
            <td>${a.tanggal}</td>
            <td><span class="badge badge-info">${a.jenis.toUpperCase()}</span></td>
            <td>${a.keterangan}</td>
            <td class="text-right ${a.arah === 'tambah' ? 'text-green' : 'text-red'}">${valText}</td>
            <td class="text-center"><button class="btn-icon-del" onclick="deletePenyesuaian('${a.id}')">Hapus</button></td>
          </tr>`;
        })
        .join('')
    : '<tr><td colspan="5" class="text-center">Belum ada data penyesuaian.</td></tr>';
}

window.deletePenyesuaian = (id) => {
  if (!confirm('Hapus penyesuaian ini?')) return;
  state.adjustments = state.adjustments.filter((a) => a.id !== id);
  saveState();
  renderAll();
  showToast('Penyesuaian dihapus');
};

// --- Input Darurat (Laba Rugi Tahun Sebelumnya) ---
document.getElementById('formDarurat').addEventListener('submit', (e) => {
  e.preventDefault();
  const tahun = Number(document.getElementById('daruratTahun').value);
  const penjualan = Number(document.getElementById('daruratPenjualan').value) || 0;
  const hpp = Number(document.getElementById('daruratHpp').value) || 0;
  const biaya = Number(document.getElementById('daruratBiaya').value) || 0;
  const keterangan = document.getElementById('daruratKeterangan').value.trim();

  if (!Array.isArray(state.historicalPL)) state.historicalPL = [];
  const existingIdx = state.historicalPL.findIndex((h) => h.tahun === tahun);
  const entry = {
    id: existingIdx >= 0 ? state.historicalPL[existingIdx].id : uid(),
    tahun,
    penjualan,
    hpp,
    biaya,
    keterangan
  };

  if (existingIdx >= 0) {
    state.historicalPL[existingIdx] = entry;
  } else {
    state.historicalPL.unshift(entry);
  }

  saveState();
  e.target.reset();
  document.getElementById('daruratTahun').value = tahun;
  renderAll();
  showToast(`Data Laba Rugi tahun ${tahun} berhasil disimpan`);
});

function renderDarurat() {
  const tbody = document.getElementById('tableDarurat');
  if (!tbody) return;
  const list = (state.historicalPL || []).slice().sort((a, b) => b.tahun - a.tahun);
  tbody.innerHTML = list.length
    ? list
        .map((h) => {
          const labaBersih = h.penjualan - h.hpp - h.biaya;
          return `<tr>
            <td><strong>${h.tahun}</strong></td>
            <td class="text-right">${formatRp(h.penjualan)}</td>
            <td class="text-right">${formatRp(h.hpp)}</td>
            <td class="text-right">${formatRp(h.biaya)}</td>
            <td class="text-right ${labaBersih >= 0 ? 'text-green' : 'text-red'}"><strong>${formatRp(labaBersih)}</strong></td>
            <td>${h.keterangan || '-'}</td>
            <td class="text-center"><button class="btn-icon-del" onclick="deleteDarurat('${h.id}')">Hapus</button></td>
          </tr>`;
        })
        .join('')
    : '<tr><td colspan="7" class="text-center">Belum ada data input darurat.</td></tr>';
}

window.deleteDarurat = (id) => {
  if (!confirm('Hapus data Laba Rugi tahun ini?')) return;
  state.historicalPL = (state.historicalPL || []).filter((h) => h.id !== id);
  saveState();
  renderAll();
  showToast('Data Laba Rugi dihapus');
};

// --- Reset Data ---
document.getElementById('btnResetPenjualan').addEventListener('click', () => {
  if (!confirm('Reset semua data penjualan?')) return;
  state.sales = [];
  saveState();
  renderAll();
  showToast('Data penjualan berhasil direset');
});

document.getElementById('btnResetPembelian').addEventListener('click', () => {
  if (!confirm('Reset semua data pembelian?')) return;
  state.purchases = [];
  saveState();
  renderAll();
  showToast('Data pembelian berhasil direset');
});

document.getElementById('btnResetProdukNilai').addEventListener('click', () => {
  if (!confirm('Reset semua Stok, HPP/Beli, dan Harga Jual produk menjadi 0?')) return;
  state.products.forEach((p) => {
    p.stok = 0;
    p.hargaBeli = 0;
    p.hppTertinggi = 0;
    p.hargaJual = 0;
    p.batches = [];
  });
  saveState();
  renderAll();
  showToast('Stok, HPP, dan Harga Jual berhasil direset ke 0');
});

document.getElementById('btnResetLainnya').addEventListener('click', () => {
  if (!confirm('Reset data lainnya (Biaya Usaha, Aset & Penyusutan, Penyesuaian, Input Darurat)?')) return;
  state.expenses = [];
  state.assets = [];
  state.adjustments = [];
  state.historicalPL = [];
  saveState();
  renderAll();
  showToast('Data biaya, aset, penyesuaian, dan input darurat berhasil direset');
});

document.getElementById('btnResetSemuaData').addEventListener('click', () => {
  if (!confirm('PERINGATAN: Reset SEMUA data aplikasi (Penjualan, Pembelian, Produk, Biaya, Aset, Penyesuaian, Input Darurat)?')) return;
  state.sales = [];
  state.purchases = [];
  state.expenses = [];
  state.assets = [];
  state.adjustments = [];
  state.historicalPL = [];
  state.products.forEach((p) => {
    p.stok = 0;
    p.hargaBeli = 0;
    p.hppTertinggi = 0;
    p.hargaJual = 0;
    p.batches = [];
  });
  saveState();
  renderAll();
  showToast('Semua data aplikasi berhasil direset');
});

// --- Laporan Keuangan ---
function getSelectedPeriodPrefix() {
  const periode = document.getElementById('laporanPeriode').value;
  const dayInput = document.getElementById('laporanTanggal');
  const monthInput = document.getElementById('laporanBulan');
  const yearInput = document.getElementById('laporanTahun');

  dayInput.style.display = 'none';
  monthInput.style.display = 'none';
  yearInput.style.display = 'none';

  if (periode === 'custom_day') {
    dayInput.style.display = 'inline-block';
    if (!dayInput.value) dayInput.value = todayISO();
    return dayInput.value;
  }
  if (periode === 'custom_month') {
    monthInput.style.display = 'inline-block';
    if (!monthInput.value) monthInput.value = todayISO().slice(0, 7);
    return monthInput.value;
  }
  if (periode === 'custom_year') {
    yearInput.style.display = 'inline-block';
    if (!yearInput.value) yearInput.value = String(new Date().getFullYear());
    return String(yearInput.value);
  }
  if (periode === 'all') return null;
  if (periode === 'today') return todayISO();

  const now = new Date();
  let y = now.getFullYear();
  if (periode === 'this_year') return String(y);

  let m = now.getMonth();
  if (periode === 'last_month') {
    m -= 1;
    if (m < 0) {
      m = 11;
      y -= 1;
    }
  }
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

function filterByPeriode(items, prefix) {
  if (!prefix) return items;
  return items.filter((item) => item.tanggal && item.tanggal.startsWith(prefix));
}

function renderLaporan() {
  const prefix = getSelectedPeriodPrefix();
  const sales = filterByPeriode(state.sales, prefix);
  const purchases = filterByPeriode(state.purchases, prefix);
  const expenses = filterByPeriode(state.expenses, prefix);
  const adjustments = filterByPeriode(state.adjustments || [], prefix);
  const assetsPurchased = filterByPeriode(state.assets.filter((a) => a.catatKas !== false), prefix);

  const adjPendapatan = adjustments
    .filter((a) => a.jenis === 'pendapatan')
    .reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const adjBiaya = adjustments
    .filter((a) => a.jenis === 'biaya')
    .reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);

  const histEntries = !prefix
    ? state.historicalPL || []
    : prefix.length === 4
      ? (state.historicalPL || []).filter((h) => String(h.tahun) === prefix)
      : [];
  const histPenjualan = histEntries.reduce((s, h) => s + (h.penjualan || 0), 0);
  const histHpp = histEntries.reduce((s, h) => s + (h.hpp || 0), 0);
  const histBiaya = histEntries.reduce((s, h) => s + (h.biaya || 0), 0);

  const pendapatan = sales.reduce((s, x) => s + x.total, 0) + adjPendapatan + histPenjualan;
  const hpp = sales.reduce((s, x) => s + x.hppTotal, 0) + histHpp;
  const labaKotor = pendapatan - hpp;

  const expByCat = {};
  expenses.forEach((e) => {
    expByCat[e.kategori] = (expByCat[e.kategori] || 0) + e.nominal;
  });
  if (histBiaya > 0) {
    expByCat['Biaya Tahun Sebelumnya (Input Darurat)'] = (expByCat['Biaya Tahun Sebelumnya (Input Darurat)'] || 0) + histBiaya;
  }
  const totalBiayaOps = expenses.reduce((s, e) => s + e.nominal, 0) + adjBiaya + histBiaya;

  let totalPenyusutan = 0;
  if (!prefix) {
    totalPenyusutan = state.assets.reduce((s, a) => s + calcAssetMetrics(a).penyusutanBulan, 0);
  } else if (prefix.length === 4) {
    const py = Number(prefix);
    for (let m = 0; m < 12; m++) {
      totalPenyusutan += state.assets.reduce((s, a) => s + calcAssetDepreciationForMonth(a, py, m), 0);
    }
  } else if (prefix.length === 7) {
    const [py, pm] = prefix.split('-').map(Number);
    totalPenyusutan = state.assets.reduce((s, a) => s + calcAssetDepreciationForMonth(a, py, pm - 1), 0);
  } else {
    const [py, pm] = prefix.split('-').map(Number);
    const daysInMonth = new Date(py, pm, 0).getDate();
    totalPenyusutan = state.assets.reduce((s, a) => s + calcAssetDepreciationForMonth(a, py, pm - 1) / daysInMonth, 0);
  }

  const labaBersih = labaKotor - totalBiayaOps - totalPenyusutan;

  const expRows = Object.entries(expByCat)
    .map(([k, v]) => `<div class="summary-row sub-item"><span>${k}</span><span>(${formatRp(v)})</span></div>`)
    .join('');

  document.getElementById('reportLabaRugi').innerHTML = `
    <div class="summary-list">
      <div class="summary-row"><span>Pendapatan Penjualan (+ Penyesuaian)</span><strong>${formatRp(pendapatan)}</strong></div>
      <div class="summary-row"><span>Harga Pokok Penjualan (HPP FIFO)</span><span class="text-red">(${formatRp(hpp)})</span></div>
      <div class="summary-row total"><span>Laba Kotor</span><span>${formatRp(labaKotor)}</span></div>
      <div class="summary-row"><span>Biaya Operasional:</span><span></span></div>
      ${expRows || '<div class="summary-row sub-item"><span>Tidak ada biaya</span><span>Rp 0</span></div>'}
      ${adjBiaya !== 0 ? `<div class="summary-row sub-item"><span>Penyesuaian Biaya</span><span>(${formatRp(adjBiaya)})</span></div>` : ''}
      <div class="summary-row sub-item"><span>Biaya Penyusutan Aset</span><span>${formatRp(totalPenyusutan)}</span></div>
      <div class="summary-row total"><span>Laba Bersih</span><span class="${labaBersih >= 0 ? 'text-green' : 'text-red'}">${formatRp(labaBersih)}</span></div>
    </div>
  `;

  const adjModal = adjustments
    .filter((a) => a.jenis === 'modal')
    .reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const adjKoreksi = adjustments
    .filter((a) => a.jenis === 'koreksi')
    .reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);

  const kasMasuk = sales.filter((x) => x.metode !== 'Piutang' || x.lunas).reduce((s, x) => s + x.total, 0) + adjPendapatan;
  const kasBeliStok = purchases.filter((x) => x.metode !== 'Hutang' || x.lunas).reduce((s, p) => s + p.total, 0);
  const kasBiaya = totalBiayaOps;
  const kasAset = assetsPurchased.reduce((s, a) => s + a.harga, 0);
  const kasPenyesuaianModalKoreksi = adjModal + adjKoreksi;
  const arusKasBersih = kasMasuk + kasPenyesuaianModalKoreksi - kasBeliStok - kasBiaya - kasAset;

  document.getElementById('reportArusKas').innerHTML = `
    <div class="summary-list">
      <div class="summary-row"><span>Arus Kas Masuk (Penjualan)</span><strong class="text-green">+ ${formatRp(kasMasuk)}</strong></div>
      ${kasPenyesuaianModalKoreksi !== 0 ? `<div class="summary-row"><span>Penambahan Modal &amp; Koreksi Kas</span><strong class="${kasPenyesuaianModalKoreksi >= 0 ? 'text-green' : 'text-red'}">${kasPenyesuaianModalKoreksi >= 0 ? '+' : '-'} ${formatRp(Math.abs(kasPenyesuaianModalKoreksi))}</strong></div>` : ''}
      <div class="summary-row"><span>Arus Kas Keluar — Pembelian Stok</span><span class="text-red">- ${formatRp(kasBeliStok)}</span></div>
      <div class="summary-row"><span>Arus Kas Keluar — Biaya Usaha</span><span class="text-red">- ${formatRp(kasBiaya)}</span></div>
      <div class="summary-row"><span>Arus Kas Keluar — Pembelian Aset</span><span class="text-red">- ${formatRp(kasAset)}</span></div>
      <div class="summary-row total"><span>Arus Kas Bersih</span><span class="${arusKasBersih >= 0 ? 'text-green' : 'text-red'}">${formatRp(arusKasBersih)}</span></div>
    </div>
  `;

  // Neraca (Posisi Keuangan Saat Ini)
  const allMasuk = state.sales.filter((x) => x.metode !== 'Piutang' || x.lunas).reduce((s, x) => s + x.total, 0);
  const allBeli = state.purchases.filter((x) => x.metode !== 'Hutang' || x.lunas).reduce((s, x) => s + x.total, 0);
  const allBiaya = state.expenses.reduce((s, x) => s + x.nominal, 0);
  const allAsetKas = state.assets.filter((a) => a.catatKas !== false).reduce((s, a) => s + a.harga, 0);
  const allAdjPendapatan = (state.adjustments || []).filter((a) => a.jenis === 'pendapatan').reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const allAdjBiaya = (state.adjustments || []).filter((a) => a.jenis === 'biaya').reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const allAdjModal = (state.adjustments || []).filter((a) => a.jenis === 'modal').reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const allAdjKoreksi = (state.adjustments || []).filter((a) => a.jenis === 'koreksi').reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const kasNeraca = allMasuk + allAdjPendapatan + allAdjModal + allAdjKoreksi - allBeli - allBiaya - allAdjBiaya - allAsetKas;

  const piutangNeraca = state.sales.filter((x) => x.metode === 'Piutang' && !x.lunas).reduce((s, x) => s + x.total, 0);
  const hutangNeraca = state.purchases.filter((x) => x.metode === 'Hutang' && !x.lunas).reduce((s, x) => s + x.total, 0);
  const persediaanNeraca = state.products.reduce((s, p) => {
    if (Array.isArray(p.batches) && p.batches.length) {
      return s + p.batches.reduce((bs, b) => bs + b.qty * b.harga, 0);
    }
    return s + p.stok * p.hargaBeli;
  }, 0);
  const asetHargaTotal = state.assets.reduce((s, a) => s + a.harga, 0);
  const asetAkumPenyusutan = state.assets.reduce((s, a) => s + calcAssetMetrics(a).akumulasi, 0);
  const asetNilaiBuku = asetHargaTotal - asetAkumPenyusutan;

  const totalAktiva = kasNeraca + piutangNeraca + persediaanNeraca + asetNilaiBuku;
  const modalDanLaba = totalAktiva - hutangNeraca;

  const currentYearPrefix = String(new Date().getFullYear());
  const salesTahunIni = filterByPeriode(state.sales, currentYearPrefix);
  const expensesTahunIni = filterByPeriode(state.expenses, currentYearPrefix);
  const adjTahunIni = filterByPeriode(state.adjustments || [], currentYearPrefix);
  const adjPendapatanTahunIni = adjTahunIni
    .filter((a) => a.jenis === 'pendapatan')
    .reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const adjBiayaTahunIni = adjTahunIni
    .filter((a) => a.jenis === 'biaya')
    .reduce((s, a) => s + (a.arah === 'tambah' ? a.nilai : -a.nilai), 0);
  const pendapatanTahunIni = salesTahunIni.reduce((s, x) => s + x.total, 0) + adjPendapatanTahunIni;
  const hppTahunIni = salesTahunIni.reduce((s, x) => s + x.hppTotal, 0);
  const biayaTahunIni = expensesTahunIni.reduce((s, e) => s + e.nominal, 0) + adjBiayaTahunIni;
  const currentYearNum = new Date().getFullYear();
  let penyusutanTahunIni = 0;
  for (let m = 0; m < 12; m++) {
    penyusutanTahunIni += state.assets.reduce((s, a) => s + calcAssetDepreciationForMonth(a, currentYearNum, m), 0);
  }

  const modalNeraca = allAdjModal;
  const labaTahunBerjalan = pendapatanTahunIni - hppTahunIni - biayaTahunIni - penyusutanTahunIni;
  const labaDitahan = modalDanLaba - modalNeraca - labaTahunBerjalan;

  document.getElementById('reportNeraca').innerHTML = `
    <div class="summary-list">
      <div class="summary-row"><strong>AKTIVA (HARTA)</strong><span></span></div>
      <div class="summary-row sub-item"><span>Kas &amp; Bank</span><span>${formatRp(kasNeraca)}</span></div>
      <div class="summary-row sub-item"><span>Piutang Usaha</span><span>${formatRp(piutangNeraca)}</span></div>
      <div class="summary-row sub-item"><span>Persediaan Barang (Stok)</span><span>${formatRp(persediaanNeraca)}</span></div>
      <div class="summary-row sub-item"><span>Aset Tetap (Harga Perolehan)</span><span>${formatRp(asetHargaTotal)}</span></div>
      <div class="summary-row sub-item"><span>(-) Akumulasi Penyusutan</span><span class="text-red">(${formatRp(asetAkumPenyusutan)})</span></div>
      <div class="summary-row total"><span>Total Aktiva</span><span class="text-blue">${formatRp(totalAktiva)}</span></div>
    </div>
    <div class="summary-list">
      <div class="summary-row"><strong>KEWAJIBAN &amp; MODAL</strong><span></span></div>
      <div class="summary-row sub-item"><span>Hutang Usaha (Supplier)</span><span>${formatRp(hutangNeraca)}</span></div>
      <div class="summary-row sub-item"><span>Modal</span><span>${formatRp(modalNeraca)}</span></div>
      <div class="summary-row sub-item"><span>Laba Ditahan</span><span>${formatRp(labaDitahan)}</span></div>
      <div class="summary-row sub-item"><span>Laba Tahun Berjalan</span><span>${formatRp(labaTahunBerjalan)}</span></div>
      <div class="summary-row total"><span>Total Kewajiban &amp; Modal</span><span class="text-green">${formatRp(hutangNeraca + modalDanLaba)}</span></div>
    </div>
  `;

  let sumNilaiStok = 0;
  let sumPotensiJual = 0;
  document.getElementById('reportStokBody').innerHTML = state.products
    .map((p) => {
      const nilaiStok = Array.isArray(p.batches) && p.batches.length
        ? p.batches.reduce((s, b) => s + b.qty * b.harga, 0)
        : p.stok * p.hargaBeli;
      const potensi = p.stok * p.hargaJual;
      sumNilaiStok += nilaiStok;
      sumPotensiJual += potensi;
      return `<tr>
        <td>${p.nama}</td>
        <td>${p.kategori}</td>
        <td class="text-right">${p.stok} ${p.satuan}</td>
        <td class="text-right">${formatRp(p.hppTertinggi || p.hargaBeli)}</td>
        <td class="text-right">${formatRp(nilaiStok)}</td>
        <td class="text-right">${formatRp(potensi)}</td>
      </tr>`;
    })
    .join('');

  document.getElementById('reportStokFoot').innerHTML = `
    <tr>
      <td colspan="4">Total Nilai Persediaan Saat Ini</td>
      <td class="text-right text-blue">${formatRp(sumNilaiStok)}</td>
      <td class="text-right text-green">${formatRp(sumPotensiJual)}</td>
    </tr>
  `;
}

document.getElementById('laporanPeriode').addEventListener('change', renderLaporan);
document.getElementById('laporanTanggal').addEventListener('change', renderLaporan);
document.getElementById('laporanBulan').addEventListener('change', renderLaporan);
document.getElementById('laporanTahun').addEventListener('change', renderLaporan);
document.getElementById('btnPrintLaporan').addEventListener('click', () => window.print());

// --- Ekspor & Impor Excel (.xlsx) ---
function downloadXlsx(filename, sheetName, rows) {
  if (typeof XLSX === 'undefined') {
    return alert('Library Excel belum termuat. Pastikan Anda terhubung ke internet.');
  }
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, filename);
}

document.getElementById('btnExportTemplateProduk').addEventListener('click', () => {
  downloadXlsx('template-produk.xlsx', 'Produk', [
    {
      nama: 'Nugget Ayam 500gr',
      kategori: 'Nugget & Olahan Ayam',
      satuan: 'Pack',
      stok: 10,
      minStok: 5,
      hargaBeli: 28000,
      hargaJual: 35000
    }
  ]);
  showToast('Template Produk (.xlsx) diunduh');
});

document.getElementById('btnExportTemplatePembelian').addEventListener('click', () => {
  downloadXlsx('template-pembelian.xlsx', 'Pembelian', [
    {
      tanggal: todayISO(),
      supplier: 'Agen Fiesta',
      namaProduk: 'Nugget Ayam 500gr',
      qty: 10,
      hargaBeli: 28000,
      catatan: 'Restock'
    }
  ]);
  showToast('Template Pembelian (.xlsx) diunduh');
});

document.getElementById('btnExportTemplatePenjualan').addEventListener('click', () => {
  downloadXlsx('template-penjualan.xlsx', 'Penjualan', [
    {
      tanggal: todayISO(),
      pelanggan: 'Umum',
      namaProduk: 'Nugget Ayam 500gr',
      qty: 2,
      hargaJual: 35000,
      metode: 'Tunai'
    }
  ]);
  showToast('Template Penjualan (.xlsx) diunduh');
});

document.getElementById('btnProsesImportExcel').addEventListener('click', () => {
  if (typeof XLSX === 'undefined') {
    return alert('Library Excel belum termuat. Pastikan Anda terhubung ke internet.');
  }
  const fileInput = document.getElementById('importExcelFile');
  const file = fileInput.files[0];
  if (!file) return alert('Pilih file Excel (.xlsx / .xls) terlebih dahulu.');
  const type = document.getElementById('importType').value;

  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const data = new Uint8Array(ev.target.result);
      const wb = XLSX.read(data, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
      if (!rows.length) return alert('File Excel kosong atau tidak memiliki data.');

      let count = 0;
      rows.forEach((row) => {
        if (type === 'produk' && row.nama) {
          const s = Number(row.stok) || 0;
          const hb = Number(row.hargaBeli) || 0;
          state.products.push({
            id: uid(),
            nama: String(row.nama).trim(),
            kategori: String(row.kategori || 'Lainnya').trim(),
            satuan: String(row.satuan || 'Pack').trim(),
            stok: s,
            minStok: Number(row.minStok) || 5,
            hargaBeli: hb,
            hppTertinggi: hb,
            hargaJual: Number(row.hargaJual) || 0,
            batches: s > 0 ? [{ qty: s, harga: hb }] : []
          });
          count++;
        } else if (type === 'pembelian' && row.namaProduk) {
          const prod = state.products.find(
            (p) => p.nama.toLowerCase() === String(row.namaProduk).trim().toLowerCase()
          );
          if (prod) {
            const q = Number(row.qty) || 0;
            const h = Number(row.hargaBeli) || 0;
            prod.stok += q;
            prod.hargaBeli = h;
            prod.hppTertinggi = Math.max(prod.hppTertinggi || 0, h);
            if (!Array.isArray(prod.batches)) prod.batches = [];
            prod.batches.push({ qty: q, harga: h });
            state.purchases.unshift({
              id: uid(),
              tanggal: String(row.tanggal || todayISO()).slice(0, 10),
              supplier: String(row.supplier || 'Supplier').trim(),
              items: [{ productId: prod.id, productName: prod.nama, qty: q, harga: h, subtotal: q * h }],
              total: q * h,
              catatan: String(row.catatan || '').trim()
            });
            count++;
          }
        } else if (type === 'penjualan' && row.namaProduk) {
          const prod = state.products.find(
            (p) => p.nama.toLowerCase() === String(row.namaProduk).trim().toLowerCase()
          );
          const q = Number(row.qty) || 0;
          if (prod && prod.stok >= q && q > 0) {
            const h = Number(row.hargaJual) || 0;
            const hppTotal = consumeStockFIFO(prod, q);
            const total = q * h;
            state.sales.unshift({
              id: uid(),
              tanggal: String(row.tanggal || todayISO()).slice(0, 10),
              pelanggan: String(row.pelanggan || 'Umum').trim(),
              items: [{ productId: prod.id, productName: prod.nama, qty: q, harga: h, subtotal: total, hppTotal }],
              diskon: 0,
              total,
              hppTotal,
              labaKotor: total - hppTotal,
              metode: String(row.metode || 'Tunai').trim()
            });
            count++;
          }
        }
      });

      saveState();
      renderAll();
      fileInput.value = '';
      showToast(`Berhasil mengimpor ${count} baris data dari Excel`);
    } catch (err) {
      alert('Gagal membaca file Excel: ' + err.message);
    }
  };
  reader.readAsArrayBuffer(file);
});

// --- Pengaturan Toko ---
document.getElementById('formPengaturan').addEventListener('submit', (e) => {
  e.preventDefault();
  state.settings = {
    namaToko: document.getElementById('setNamaToko').value.trim() || 'DFrozen Mart',
    pemilik: document.getElementById('setPemilik').value.trim(),
    telepon: document.getElementById('setTelepon').value.trim(),
    alamat: document.getElementById('setAlamat').value.trim()
  };
  saveState();
  renderAll();
  showToast('Pengaturan toko disimpan');
});

// --- Backup, Restore, Reset ---
document.getElementById('btnExportBackup').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dfrozen-mart-backup-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Backup JSON berhasil diunduh');
});

document.getElementById('inputImportBackup').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (!parsed.products || !parsed.sales || !parsed.purchases) {
        throw new Error('Format file tidak sesuai.');
      }
      state = parsed;
      saveState();
      renderAll();
      showToast('Data berhasil dipulihkan');
    } catch (err) {
      alert('Gagal memulihkan data: ' + err.message);
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

document.getElementById('btnResetDemo').addEventListener('click', () => {
  if (!confirm('Reset semua data ke data contoh awal?')) return;
  state = getSampleData();
  saveState();
  renderAll();
  showToast('Data direset ke contoh awal');
});

// --- Init ---
(function init() {
  const today = todayISO();
  ['beliTanggal', 'jualTanggal', 'biayaTanggal', 'asetTanggal', 'adjTanggal'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = today;
  });
  document.getElementById('todayDate').textContent = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  document.getElementById('beliItemsContainer').appendChild(createItemRow('beli'));
  document.getElementById('jualItemsContainer').appendChild(createItemRow('jual'));
  updateAsetPreview();
  renderAll();
})();
