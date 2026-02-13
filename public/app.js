const addProductForm = document.getElementById('add-product-form');
const productList = document.getElementById('product-list');
const totalCount = document.getElementById('total-count');
const lastUpdate = document.getElementById('last-update');
const modal = document.getElementById('modal');
const addProductBtn = document.getElementById('add-product-btn');
const closeBtn = document.querySelector('.close');

// Modal Logic
addProductBtn.onclick = () => modal.classList.remove('hidden');
closeBtn.onclick = () => modal.classList.add('hidden');
window.onclick = (e) => {
    if (e.target == modal) modal.classList.add('hidden');
}

// Fetch and Render Products
async function loadProducts() {
    const res = await fetch('/api/products');
    const json = await res.json();

    if (json.data) {
        renderTable(json.data);
        updateMetrics(json.data);
    }
}

function renderTable(products) {
    productList.innerHTML = products.map(p => `
        <tr>
            <td>
                <div style="font-weight: 500;">${p.name || 'Loading...'}</div>
                <a href="${p.url}" target="_blank" style="font-size: 0.8em; color: var(--primary); text-decoration: none;">${new URL(p.url).hostname}</a>
            </td>
            <td>
                <span style="font-size: 1.1em; font-weight: 600;">$${p.current_price || '---'}</span>
            </td>
            <td>
                <div style="font-size: 0.8em; color: var(--text-muted);">Last checked: ${new Date(p.last_checked).toLocaleTimeString()}</div>
            </td>
            <td>
                <button class="btn danger" onclick="deleteProduct(${p.id})">Delete</button>
            </td>
        </tr>
    `).join('');
}

function updateMetrics(products) {
    totalCount.textContent = products.length;
    lastUpdate.textContent = new Date().toLocaleTimeString();
}

// Add Product
addProductForm.onsubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(addProductForm);
    const data = {
        url: formData.get('url'),
        selector: formData.get('selector')
    };

    const submitBtn = addProductForm.querySelector('button');
    const originalText = submitBtn.textContent;
    submitBtn.textContent = 'Scraping...';
    submitBtn.disabled = true;

    try {
        const res = await fetch('/api/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        const json = await res.json();

        if (res.ok) {
            modal.classList.add('hidden');
            addProductForm.reset();
            loadProducts();
        } else {
            alert('Error: ' + json.error);
        }
    } catch (err) {
        alert('Failed to add product');
    } finally {
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
    }
};

async function deleteProduct(id) {
    if (confirm('Are you sure?')) {
        await fetch(`/api/products/${id}`, { method: 'DELETE' });
        loadProducts();
    }
}

// Logout
document.getElementById('logout-btn').onclick = async () => {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/login.html';
};

// Upgrade
document.getElementById('upgrade-btn').onclick = async () => {
    try {
        const res = await fetch('/api/checkout', { method: 'POST' });
        const json = await res.json();
        if (json.url) {
            window.location.href = json.url;
        } else {
            alert('Error starting checkout: ' + json.error);
        }
    } catch (err) {
        alert('Failed to contact server');
    }
};

// Initial Load
loadProducts();
