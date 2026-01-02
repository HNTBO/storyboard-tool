const http = require('http');

function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3001,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        console.log(`[${method} ${path}] Status: ${res.statusCode}`);
        try {
          resolve(JSON.parse(data));
        } catch {
          resolve(data);
        }
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function run() {
  try {
    console.log('1. Creating characters...');
    const char1 = await request('POST', '/api/characters', { name: 'TestChar A' });
    const char2 = await request('POST', '/api/characters', { name: 'TestChar B' });
    
    console.log(`Created: ${char1.name} (${char1.id}), ${char2.name} (${char2.id})`);

    console.log('2. Getting current list...');
    let list = await request('GET', '/api/characters');
    console.log('Current order:', list.items.map(c => c.name).join(', '));

    console.log('3. Reordering (swapping)...');
    // Find our chars in the list
    const id1 = char1.id;
    const id2 = char2.id;
    
    // Construct new order: put id2 before id1
    // Filter out our test chars first to be clean, or just move them to front
    const otherIds = list.items.filter(c => c.id !== id1 && c.id !== id2).map(c => c.id);
    const newIds = [id2, id1, ...otherIds];
    
    const reorderRes = await request('PUT', '/api/characters/reorder', { ids: newIds });
    console.log('Reorder response:', reorderRes);

    console.log('4. Verifying new order...');
    list = await request('GET', '/api/characters');
    const index1 = list.items.findIndex(c => c.id === id1);
    const index2 = list.items.findIndex(c => c.id === id2);
    
    console.log(`New indices: A=${index1}, B=${index2}`);
    console.log('New order:', list.items.map(c => c.name).join(', '));

    if (index2 < index1) {
      console.log('SUCCESS: B is now before A');
    } else {
      console.error('FAILURE: Order did not change or is wrong');
    }

    // Cleanup
    await request('DELETE', `/api/characters/${id1}?deleteFolder=true`);
    await request('DELETE', `/api/characters/${id2}?deleteFolder=true`);

  } catch (err) {
    console.error('Test failed:', err);
  }
}

run();
