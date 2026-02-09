const http = require('http');

const req = http.get('http://localhost:3000/', (res) => {
    console.log(`STATUS: ${res.statusCode}`);
    let data = '';
    res.on('data', (chunk) => data += chunk);
    res.on('end', () => {
        console.log('BODY HEAD:', data.substring(0, 100));
    });
});

req.on('error', (e) => {
    console.error(`PROBLEM: ${e.message}`);
});
