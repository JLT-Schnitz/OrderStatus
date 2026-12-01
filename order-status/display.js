import { stores } from './stores.js';

const endpoint = 'https://schnitz.redcatcloud.com.au/api/v1/public/order-statuses/';
const pollMs = 5000;

const storeId = new URLSearchParams(location.search).get('storeID');
const settings = Object.hasOwn(stores, storeId) ? stores[storeId] : null;
const orders = document.querySelector('#orders');
const store = document.querySelector('#store');
const message = document.querySelector('#message');
let lastUpdated;

function renderStage(stage) {
  const section = document.createElement('section');
  if (stage.type === 2) section.dataset.ready = '';
  const heading = document.createElement('h2');
  heading.textContent = stage.label;
  section.append(heading);
  if (!stage.orders.length) {
    const empty = document.createElement('p');
    empty.textContent = 'No orders';
    section.append(empty);
    return section;
  }
  const list = document.createElement('ul');
  for (const number of stage.orders) {
    const item = document.createElement('li');
    item.textContent = '#' + number;
    list.append(item);
  }
  section.append(list);
  return section;
}

async function refresh() {
  const started = performance.now();
  try {
    const response = await fetch(endpoint + encodeURIComponent(settings.screenUUID), {
      mode: 'cors', credentials: 'omit', cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Redcat HTTP ' + response.status);
    const stages = normalizeStages(await response.json());
    store.textContent = settings.storeName;
    store.hidden = false;
    orders.replaceChildren(...stages.map(renderStage));
    lastUpdated = new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
    message.textContent = 'Updated at ' + lastUpdated;
  } catch (error) {
    console.warn('Redcat order status refresh failed', error);
    message.textContent = lastUpdated
      ? 'Live updates unavailable. Showing orders from ' + lastUpdated + '.'
      : 'Could not load orders. Retrying shortly.';
  }
  setTimeout(refresh, Math.max(0, pollMs - (performance.now() - started)));
}

if (/^[1-9][0-9]*$/.test(storeId ?? '')) {
  if (settings && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(settings.screenUUID)) {
    refresh();
  } else {
    message.textContent = 'Order status is unavailable for this store.';
  }
} else {
  message.textContent = 'Open a store’s order status link to see its orders.';
}

function normalizeStages(payload) {
  if (payload?.success !== true || !Array.isArray(payload.data)) {
    throw new Error('Invalid Redcat response');
  }
  return payload.data.map(stage => {
    if (typeof stage?.DisplayName !== 'string' || !Array.isArray(stage.Orders)) {
      throw new Error('Invalid Redcat stage');
    }
    const orders = stage.Orders
      .map(order => order?.OrderNumber)
      .filter(number => typeof number === 'string' || typeof number === 'number')
      .map(number => String(number).trim().replace(/^#/, ''))
      .filter(number => /^[a-z0-9-]{1,32}$/i.test(number));
    return { label: stage.DisplayName, type: stage.Type, orders };
  });
}
