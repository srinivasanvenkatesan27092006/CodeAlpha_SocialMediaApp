const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const db = require('./db');
const path = require('path');
const multer = require('multer');
const http = require('http');
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Socket.io connection
io.on('connection', (socket) => {
    console.log('A user connected');
    socket.on('disconnect', () => {
        console.log('User disconnected');
    });
});

// Helper to broadcast events
const broadcast = (event, data) => {
    io.emit(event, data);
};

// Multer Storage
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, '../public/uploads/'));
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});
const upload = multer({ storage: storage });

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, '../public')));

// Explicitly serve index.html for root path (fallback)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Upload Endpoint
app.post('/api/upload', upload.single('image'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }
    const imageUrl = `/uploads/${req.file.filename}`;
    res.json({ imageUrl });
});

// Helper function to get user by ID
const getUserById = (id) => {
    return new Promise((resolve, reject) => {
        db.get('SELECT id, username, bio, avatar_url, created_at FROM users WHERE id = ?', [id], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
};

/* =========================================
   AUTH ROUTES
   ========================================= */

// Register
app.post('/api/auth/register', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required' });
    }

    const hash = bcrypt.hashSync(password, 10);
    const stmt = db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)');
    stmt.run([username, hash], function (err) {
        if (err) {
            if (err.message.includes('UNIQUE constraint failed')) {
                return res.status(400).json({ error: 'Username already exists' });
            }
            return res.status(500).json({ error: err.message });
        }
        res.status(201).json({ id: this.lastID, username });
    });
    stmt.finalize();
});

// Login
app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;
    db.get('SELECT * FROM users WHERE username = ?', [username], (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(400).json({ error: 'User not found' });

        if (!bcrypt.compareSync(password, user.password_hash)) {
            return res.status(400).json({ error: 'Invalid password' });
        }

        // In a real app, use JWT. Here, we'll return the user ID to store in localStorage for simplicity.
        res.json({ id: user.id, username: user.username, bio: user.bio, avatar_url: user.avatar_url });
    });
});

/* =========================================
   USER ROUTES
   ========================================= */

// Get User Profile
app.get('/api/users/:id', async (req, res) => {
    try {
        const user = await getUserById(req.params.id);
        if (!user) return res.status(404).json({ error: 'User not found' });

        // Get follower/following counts
        db.get('SELECT COUNT(*) as followers FROM follows WHERE following_id = ?', [user.id], (err, followerRow) => {
            db.get('SELECT COUNT(*) as following FROM follows WHERE follower_id = ?', [user.id], (err, followingRow) => {
                res.json({ ...user, followers: followerRow.followers, following: followingRow.following });
            });
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Follow User
app.post('/api/users/:id/follow', (req, res) => {
    const { followerId } = req.body; // In real app, get from session/token
    const followingId = req.params.id;

    if (!followerId) return res.status(401).json({ error: 'Unauthorized' });

    db.run('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)', [followerId, followingId], function (err) {
        if (err) {
            // Ignore duplicate follows silently or return success
            return res.json({ success: true });
        }
        res.json({ success: true });
    });
});

/* =========================================
   POST ROUTES
   ========================================= */

// Create Post
app.post('/api/posts', (req, res) => {
    const { userId, content, imageUrl } = req.body;
    if (!userId || (!content && !imageUrl)) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    const stmt = db.prepare('INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)');
    stmt.run([userId, content, imageUrl], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        const newPostId = this.lastID;

        // Fetch full post data to broadcast
        db.get(`SELECT p.*, u.username, u.avatar_url, 0 as comment_count 
                FROM posts p JOIN users u ON p.user_id = u.id 
                WHERE p.id = ?`, [newPostId], (err, row) => {
            if (!err && row) {
                broadcast('new_post', row);
            }
        });

        res.status(201).json({ id: newPostId });
    });
    stmt.finalize();
});

// Get Feed (Global feed for simplicity, or followed users)
app.get('/api/posts', (req, res) => {
    const userId = req.query.userId;
    let sql = `
        SELECT p.*, u.username, u.avatar_url,
        (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comment_count
        FROM posts p
        JOIN users u ON p.user_id = u.id
    `;
    const params = [];

    if (userId) {
        sql += ` WHERE p.user_id = ?`;
        params.push(userId);
    }

    sql += ` ORDER BY p.created_at DESC LIMIT 50`;

    db.all(sql, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// Like Post
app.post('/api/posts/:id/like', (req, res) => {
    const { userId } = req.body;
    const postId = req.params.id;

    db.run('INSERT INTO likes (user_id, post_id) VALUES (?, ?)', [userId, postId], function (err) {
        if (err) return res.json({ success: true }); // Already liked

        // Increment likes count
        db.run('UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?', [postId], function (err) {
            // Broadcast update
            db.get('SELECT likes_count FROM posts WHERE id = ?', [postId], (err, row) => {
                if (!err && row) {
                    broadcast('update_like', { postId, likes_count: row.likes_count });
                }
            });
        });
        res.json({ success: true });
    });
});

/* =========================================
   COMMENT ROUTES
   ========================================= */

// Add Comment
app.post('/api/posts/:id/comments', (req, res) => {
    const { userId, content } = req.body;
    const postId = req.params.id;

    if (!content) return res.status(400).json({ error: 'Content required' });

    db.run('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)', [postId, userId, content], function (err) {
        if (err) return res.status(500).json({ error: err.message });

        // Broadcast new comment
        db.get('SELECT username FROM users WHERE id = ?', [userId], (err, user) => {
            if (!err && user) {
                broadcast('new_comment', { postId, username: user.username, content });
            }
        });

        res.status(201).json({ id: this.lastID });
    });
});

// Get Comments
app.get('/api/posts/:id/comments', (req, res) => {
    const sql = `
        SELECT c.*, u.username, u.avatar_url
        FROM comments c
        JOIN users u ON c.user_id = u.id
        WHERE c.post_id = ?
        ORDER BY c.created_at ASC
    `;
    db.all(sql, [req.params.id], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
