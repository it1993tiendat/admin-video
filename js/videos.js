(async function () {
  const user = await AppLayout.init('videos');
  if (!user) return;

  const tbody = document.getElementById('videos-tbody');
  const searchInput = document.getElementById('search-input');
  const categoryFilter = document.getElementById('category-filter');
  const modalBackdrop = document.getElementById('video-modal');
  const modalTitle = document.getElementById('modal-title');
  const videoForm = document.getElementById('video-form');

  let categories = [];
  let videos = [];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function loadCategories() {
    const res = await AppApi.request('/api/categories');
    categories = res.categories || [];

    const filterOptions = ['<option value="all">Tất cả danh mục</option>']
      .concat(categories.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`))
      .join('');
    categoryFilter.innerHTML = filterOptions;

    const modalSelect = document.getElementById('video-category');
    modalSelect.innerHTML = categories
      .map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`)
      .join('');
  }

  async function loadVideos() {
    const q = new URLSearchParams();
    if (searchInput.value.trim()) q.set('search', searchInput.value.trim());
    if (categoryFilter.value && categoryFilter.value !== 'all') q.set('categoryId', categoryFilter.value);

    const res = await AppApi.request(`/api/videos?${q.toString()}`);
    videos = res.videos || [];
    renderTable();
  }

  function renderTable() {
    if (videos.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 28px;">
            Không tìm thấy video nào.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = videos
      .map(
        (v) => `
        <tr>
          <td><strong>#${v.id}</strong></td>
          <td><img class="thumb-img" src="${escapeHtml(v.thumbnail)}" alt="${escapeHtml(v.title)}" /></td>
          <td>
            <div class="video-title-cell">${escapeHtml(v.title)}</div>
            <div class="video-cat-sub">${escapeHtml(v.category_name || 'Chưa phân loại')}</div>
          </td>
          <td><strong>${AppApi.formatNumber(v.views)}</strong></td>
          <td>${AppApi.formatStorage(v.storage_mb)}</td>
          <td>
            <div class="action-group">
              <button class="btn btn-primary-soft btn-sm" type="button" data-action="edit" data-id="${v.id}">Edit</button>
              <button class="btn btn-danger-soft btn-sm" type="button" data-action="delete" data-id="${v.id}">Delete</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');
  }

  function openModal(video = null) {
    if (video) {
      modalTitle.textContent = `Chỉnh sửa Video #${video.id}`;
      document.getElementById('video-id').value = video.id;
      document.getElementById('video-title').value = video.title;
      document.getElementById('video-thumbnail').value = video.thumbnail;
      document.getElementById('video-category').value = video.category_id || (categories[0]?.id ?? 1);
      document.getElementById('video-views').value = video.views;
      document.getElementById('video-storage').value = video.storage_mb;
    } else {
      modalTitle.textContent = 'Thêm Video Mới';
      document.getElementById('video-id').value = '';
      document.getElementById('video-title').value = '';
      document.getElementById('video-thumbnail').value = '';
      document.getElementById('video-category').value = categories[0]?.id ?? 1;
      document.getElementById('video-views').value = 0;
      document.getElementById('video-storage').value = 120;
    }
    modalBackdrop.classList.add('open');
  }

  function closeModal() {
    modalBackdrop.classList.remove('open');
  }

  document.getElementById('btn-add-video').addEventListener('click', () => openModal(null));
  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('modal-cancel-btn').addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  videoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('video-id').value;
    const payload = {
      title: document.getElementById('video-title').value.trim(),
      thumbnail: document.getElementById('video-thumbnail').value.trim(),
      category_id: Number(document.getElementById('video-category').value),
      views: Number(document.getElementById('video-views').value),
      storage_mb: Number(document.getElementById('video-storage').value)
    };

    try {
      if (id) {
        const res = await AppApi.request(`/api/videos/${id}`, { method: 'PUT', body: payload });
        AppApi.showToast(res.message || 'Cập nhật thành công!');
      } else {
        const res = await AppApi.request('/api/videos', { method: 'POST', body: payload });
        AppApi.showToast(res.message || 'Thêm video thành công!');
      }
      closeModal();
      await loadVideos();
    } catch (err) {
      AppApi.showToast(err.message, 'error');
    }
  });

  tbody.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const action = btn.dataset.action;

    if (action === 'edit') {
      const target = videos.find((v) => v.id === id);
      if (target) openModal(target);
    } else if (action === 'delete') {
      const target = videos.find((v) => v.id === id);
      if (!confirm(`Bạn có chắc muốn xóa video "${target?.title || '#' + id}"?`)) return;
      try {
        const res = await AppApi.request(`/api/videos/${id}`, { method: 'DELETE' });
        AppApi.showToast(res.message || 'Đã xóa video.');
        await loadVideos();
      } catch (err) {
        AppApi.showToast(err.message, 'error');
      }
    }
  });

  let debounceTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(loadVideos, 200);
  });
  categoryFilter.addEventListener('change', loadVideos);

  try {
    await loadCategories();
    await loadVideos();
  } catch (err) {
    AppApi.showToast(err.message, 'error');
  }
})();
