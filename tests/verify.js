const http = require('http');

function request(path, method, body, token = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 3000,
            path: '/api' + path,
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, body: JSON.parse(data) });
                } catch (e) {
                    resolve({ status: res.statusCode, body: data });
                }
            });
        });

        req.on('error', (e) => reject(e));

        if (body) {
            req.write(JSON.stringify(body));
        }
        req.end();
    });
}

async function runTests() {
    console.log('Starting verification...');
    const username = 'testuser_' + Date.now();
    const password = 'password123';
    let userId;

    // 1. Register
    try {
        console.log(`\n[1] Registering user ${username}...`);
        const regRes = await request('/auth/register', 'POST', { username, password });
        console.log('Status:', regRes.status);
        if (regRes.status === 201) {
            console.log('SUCCESS: Registered');
        } else {
            console.error('FAILED: Registration', regRes.body);
            return;
        }
    } catch (e) { console.error(e); }

    // 2. Login
    try {
        console.log('\n[2] Logging in...');
        const loginRes = await request('/auth/login', 'POST', { username, password });
        console.log('Status:', loginRes.status);
        if (loginRes.status === 200 && loginRes.body.id) {
            userId = loginRes.body.id;
            console.log('SUCCESS: Logged in, User ID:', userId);
        } else {
            console.error('FAILED: Login', loginRes.body);
            return;
        }
    } catch (e) { console.error(e); }

    // 3. Create Post
    let postId;
    try {
        console.log('\n[3] Creating post...');
        const postRes = await request('/posts', 'POST', { userId, content: 'Hello World from test!', imageUrl: '' });
        console.log('Status:', postRes.status);
        if (postRes.status === 201) {
            postId = postRes.body.id;
            console.log('SUCCESS: Post created, ID:', postId);
        } else {
            console.error('FAILED: Create Post', postRes.body);
        }
    } catch (e) { console.error(e); }

    // 4. Like Post
    try {
        console.log(`\n[4] Liking post ${postId}...`);
        const likeRes = await request(`/posts/${postId}/like`, 'POST', { userId });
        console.log('Status:', likeRes.status);
        if (likeRes.status === 200) {
            console.log('SUCCESS: Post liked');
        } else {
            console.error('FAILED: Like Post', likeRes.body);
        }
    } catch (e) { console.error(e); }

    // 5. Get Profile and Verify
    try {
        console.log(`\n[5] Fetching profile for ${userId}...`);
        const profileRes = await request(`/users/${userId}`, 'GET');
        console.log('Status:', profileRes.status);
        if (profileRes.status === 200 && profileRes.body.username === username) {
            console.log('SUCCESS: Profile fetched correct username');
        } else {
            console.error('FAILED: Profile fetch', profileRes.body);
        }
    } catch (e) { console.error(e); }

    console.log('\nVerification complete.');
}

runTests();
