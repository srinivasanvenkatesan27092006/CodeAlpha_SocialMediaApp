const API_URL = '/api';
let currentUser = null;

// DOM Elements
const app = document.getElementById('app');
const navbar = document.getElementById('navbar');
const authContainer = document.getElementById('auth-container');
const mainContent = document.getElementById('main-content');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const showRegisterLink = document.getElementById('show-register');
const showLoginLink = document.getElementById('show-login');
const toastEl = document.getElementById('toast');

// Views
const feedView = document.getElementById('feed-view');
const profileView = document.getElementById('profile-view');

// Nav Links
const navFeed = document.getElementById('nav-feed');
const navProfile = document.getElementById('nav-profile');
const navLogout = document.getElementById('nav-logout');

// inputs
const postContentInput = document.getElementById('post-content');
const postImageFileInput = document.getElementById('post-image-file');
const postImageUrlInput = document.getElementById('post-image-url');
const createPostBtn = document.getElementById('create-post-btn');
const imagePreviewContainer = document.getElementById('image-preview-container');
const imagePreview = document.getElementById('image-preview');
const removeImageBtn = document.getElementById('remove-image-btn');

// Initialization
async function init() {
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
        try {
            currentUser = JSON.parse(savedUser);
            // VALIDATE SESSION: Check if user actually exists in DB
            const res = await fetch(`${API_URL}/users/${currentUser.id}`);
            if (!res.ok) {
                throw new Error('Session expired');
            }
            showMainApp();
        } catch (e) {
            console.warn('Invalid session, logging out:', e);
            logout();
        }
    } else {
        showAuth();
    }
}

function logout() {
    currentUser = null;
    localStorage.removeItem('user');
    showAuth();
    showToast('Logged out');
}

// Auth Logic
// Login
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;

    try {
        const res = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();

        if (res.ok) {
            currentUser = data;
            localStorage.setItem('user', JSON.stringify(currentUser));
            showMainApp();
            showToast('Logged in successfully');
        } else {
            showToast(data.error || 'Login failed');
        }
    } catch (err) {
        showToast('Login error: ' + err.message);
    }
});

// Register
registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('register-username').value;
    const password = document.getElementById('register-password').value;

    try {
        const res = await fetch(`${API_URL}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();

        if (res.ok) {
            showToast('Account created! Please log in.');
            toggleAuthForms();
        } else {
            showToast(data.error || 'Registration failed');
        }
    } catch (err) {
        showToast('Registration error: ' + err.message);
    }
});

showRegisterLink.addEventListener('click', (e) => {
    e.preventDefault();
    toggleAuthForms();
});

showLoginLink.addEventListener('click', (e) => {
    e.preventDefault();
    toggleAuthForms();
});

function toggleAuthForms() {
    loginForm.classList.toggle('hidden');
    registerForm.classList.toggle('hidden');
}

function showAuth() {
    authContainer.classList.remove('hidden');
    mainContent.classList.add('hidden');
    navbar.classList.add('hidden');
}

function showMainApp() {
    authContainer.classList.add('hidden');
    mainContent.classList.remove('hidden');
    navbar.classList.remove('hidden');
    loadFeed();
}

navLogout.addEventListener('click', (e) => {
    e.preventDefault();
    logout();
});

// Navigation
navFeed.addEventListener('click', (e) => {
    e.preventDefault();
    setActiveNav(navFeed);
    showView(feedView);
    loadFeed();
});

navProfile.addEventListener('click', (e) => {
    e.preventDefault();
    setActiveNav(navProfile);
    showView(profileView);
    loadProfile(currentUser.id);
});

function setActiveNav(link) {
    document.querySelectorAll('.nav-links a').forEach(el => el.classList.remove('active'));
    link.classList.add('active');
}

function showView(view) {
    feedView.classList.add('hidden');
    profileView.classList.add('hidden');
    view.classList.remove('hidden');
}

// Feed Logic
async function loadFeed() {
    try {
        const res = await fetch(`${API_URL}/posts`);
        if (!res.ok) throw new Error('Failed to fetch posts');
        const posts = await res.json();
        const container = document.getElementById('posts-container');
        if (posts.length === 0) {
            container.innerHTML = '<p style="text-align:center; padding: 2rem; color: var(--text-muted);">No posts yet. Be the first!</p>';
        } else {
            container.innerHTML = posts.map(post => createPostElement(post)).join('');
            attachPostListeners(); // Re-attach listeners to new elements
        }
    } catch (err) {
        console.error('Failed to load feed', err);
        showToast('Failed to load feed');
    }
}

// File Input Handler
postImageFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            imagePreview.src = e.target.result;
            imagePreviewContainer.classList.remove('hidden');
        };
        reader.readAsDataURL(file);
    }
});

removeImageBtn.addEventListener('click', () => {
    postImageFileInput.value = '';
    postImageUrlInput.value = '';
    imagePreview.src = '';
    imagePreviewContainer.classList.add('hidden');
});

// Create Post
createPostBtn.addEventListener('click', async () => {
    const content = postContentInput.value;
    const file = postImageFileInput.files[0];

    if (!content && !file) {
        showToast('Please add text or an image');
        return;
    }

    createPostBtn.disabled = true;
    createPostBtn.textContent = 'Posting...';

    try {
        let imageUrl = '';

        // Upload Image if selected
        if (file) {
            const formData = new FormData();
            formData.append('image', file);

            const uploadRes = await fetch(`${API_URL}/upload`, {
                method: 'POST',
                body: formData
            });

            if (!uploadRes.ok) throw new Error('Image upload failed');
            const uploadData = await uploadRes.json();
            imageUrl = uploadData.imageUrl;
        }

        const res = await fetch(`${API_URL}/posts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser.id, content, imageUrl })
        });

        if (res.ok) {
            postContentInput.value = '';
            postImageFileInput.value = '';
            imagePreviewContainer.classList.add('hidden');
            await loadFeed();
            showToast('Post created!');
        } else {
            showToast('Failed to create post');
        }
    } catch (e) {
        showToast('Error creating post: ' + e.message);
    } finally {
        createPostBtn.disabled = false;
        createPostBtn.textContent = 'Post';
    }
});

function createPostElement(post) {
    return `
        <div class="post-card" data-id="${post.id}">
            <div class="post-header">
                <div class="avatar-small">${post.username ? post.username[0].toUpperCase() : '?'}</div>
                <div class="post-info">
                    <h4>${post.username || 'Unknown User'}</h4>
                    <span class="post-time">${new Date(post.created_at).toLocaleDateString()} ${new Date(post.created_at).toLocaleTimeString()}</span>
                </div>
            </div>
            <div class="post-body">
                ${post.content ? `<p style="margin-bottom: 1rem;">${escapeHtml(post.content)}</p>` : ''}
                ${post.image_url ? `<img src="${post.image_url}" class="post-image" alt="Post content" onerror="this.classList.add('hidden')">` : ''}
            </div>
            <div class="post-footer">
                <button class="action-btn like-btn" data-id="${post.id}">
                    <i class="far fa-heart"></i> <span class="like-count">${post.likes_count || 0}</span>
                </button>
                <button class="action-btn comment-btn" data-id="${post.id}">
                    <i class="far fa-comment"></i> ${post.comment_count || 0}
                </button>
            </div>
            <div class="comments-section hidden" id="comments-${post.id}">
                <div class="comments-list" id="comments-list-${post.id}"></div>
                <div style="display: flex; gap: 0.5rem; margin-top: 0.5rem;">
                    <input type="text" class="comment-input" placeholder="Add a comment..." style="flex: 1; padding: 0.5rem; border: 1px solid #ddd; border-radius: 4px;">
                    <button class="btn-secondary submit-comment" data-id="${post.id}">Post</button>
                </div>
            </div>
        </div>
    `;
}

function escapeHtml(text) {
    if (!text) return '';
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function attachPostListeners() {
    // Like buttons
    document.querySelectorAll('.like-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const btnEl = e.currentTarget;
            const postId = btnEl.dataset.id;

            // Prevent multiple clicks
            if (btnEl.classList.contains('liking')) return;
            btnEl.classList.add('liking');

            try {
                const res = await fetch(`${API_URL}/posts/${postId}/like`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ userId: currentUser.id })
                });

                if (res.ok) {
                    const countSpan = btnEl.querySelector('.like-count');
                    let count = parseInt(countSpan.textContent) || 0;
                    countSpan.textContent = count + 1;
                    btnEl.querySelector('i').classList.remove('far');
                    btnEl.querySelector('i').classList.add('fas');
                    btnEl.querySelector('i').style.color = '#ef4444';
                    btnEl.classList.add('liked');
                }
            } catch (err) {
                console.error(err);
            } finally {
                btnEl.classList.remove('liking');
            }
        });
    });

    // Comment buttons (Toggle)
    document.querySelectorAll('.comment-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const postId = e.currentTarget.dataset.id;
            const section = document.getElementById(`comments-${postId}`);
            section.classList.toggle('hidden');
            if (!section.classList.contains('hidden')) {
                loadComments(postId);
            }
        });
    });

    // Submit Comment
    document.querySelectorAll('.submit-comment').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const postId = e.target.dataset.id;
            const input = e.target.previousElementSibling;
            const content = input.value;

            if (!content) return;

            try {
                const res = await fetch(`${API_URL}/posts/${postId}/comments`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ userId: currentUser.id, content })
                });

                if (res.ok) {
                    input.value = '';
                    loadComments(postId);
                } else {
                    showToast('Failed to post comment');
                }
            } catch (err) {
                showToast('Error posting comment');
            }
        });
    });
}

async function loadComments(postId) {
    try {
        const res = await fetch(`${API_URL}/posts/${postId}/comments`);
        const comments = await res.json();
        const list = document.getElementById(`comments-list-${postId}`);
        if (comments.length > 0) {
            list.innerHTML = comments.map(c => `
                <div class="comment">
                    <span class="comment-user"><strong>${c.username}:</strong></span>
                    <span>${escapeHtml(c.content)}</span>
                </div>
            `).join('');
        } else {
            list.innerHTML = '<div style="font-size:0.8rem; color:grey;">No comments yet.</div>';
        }
    } catch (err) {
        console.error(err);
    }
}

// Profile Logic
async function loadProfile(userId) {
    try {
        const res = await fetch(`${API_URL}/users/${userId}`);
        if (!res.ok) {
            if (res.status === 404 && userId === currentUser.id) {
                // Current user not found!
                logout();
                return;
            }
            throw new Error('User not found');
        }
        const user = await res.json();

        document.getElementById('profile-username').textContent = user.username;
        document.getElementById('profile-bio').textContent = user.bio || 'No bio yet';
        document.getElementById('profile-followers').textContent = user.followers;
        document.getElementById('profile-following').textContent = user.following;

        // Load User Posts
        const postsRes = await fetch(`${API_URL}/posts?userId=${userId}`);
        const posts = await postsRes.json();
        const container = document.getElementById('profile-posts-container');

        if (posts.length === 0) {
            container.innerHTML = '<p style="color: var(--text-muted); text-align: center; margin-top: 2rem;">No posts yet.</p>';
        } else {
            container.innerHTML = posts.map(post => createPostElement(post)).join('');
            // Need to attach listeners for these specific buttons too
            attachPostListeners();
        }

        const followBtn = document.getElementById('follow-btn');
        if (currentUser.id !== user.id) {
            followBtn.classList.remove('hidden');
            followBtn.onclick = () => followUser(user.id);
        } else {
            followBtn.classList.add('hidden');
        }

    } catch (err) {
        console.error(err);
        showToast('Failed to load profile');
    }
}

async function followUser(userId) {
    try {
        const res = await fetch(`${API_URL}/users/${userId}/follow`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ followerId: currentUser.id })
        });

        if (res.ok) {
            showToast('Followed!');
            loadProfile(userId); // Refresh stats
        }
    } catch (err) {
        showToast('Failed to follow');
    }
}

// Toast
function showToast(msg) {
    console.log('Toast:', msg);
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    setTimeout(() => {
        toastEl.classList.add('hidden');
    }, 5000);
}

// Global Error Handler
window.onerror = function (msg, url, lineNo, columnNo, error) {
    const errorMsg = `Error: ${msg} at line ${lineNo}`;
    console.error(errorMsg, error);
    showToast(errorMsg);
    return false;
};

window.addEventListener('unhandledrejection', event => {
    const errorMsg = `Promise Error: ${event.reason}`;
    console.error(errorMsg);
    showToast(errorMsg);
});

// Socket.io Real-time
const socket = io();

socket.on('connect', () => {
    console.log('Connected to real-time updates');
});

socket.on('new_post', (post) => {
    // Only prepend if we are on the main feed
    if (!feedView.classList.contains('hidden')) {
        const container = document.getElementById('posts-container');
        // Remove "no posts" message if exists
        if (container.querySelector('p')) container.innerHTML = '';

        const html = createPostElement(post);
        container.insertAdjacentHTML('afterbegin', html);
        attachPostListeners(); // Re-attach for the new element
        showToast('New post received!');
    }
});

socket.on('update_like', (data) => {
    const btn = document.querySelector(`.like-btn[data-id="${data.postId}"]`);
    if (btn) {
        const countSpan = btn.querySelector('.like-count');
        countSpan.textContent = data.likes_count;
    }
});

socket.on('new_comment', (data) => {
    const list = document.getElementById(`comments-list-${data.postId}`);
    const section = document.getElementById(`comments-${data.postId}`);

    // Only append if the comments section exists and is visible (optional, or just append anyway)
    if (list) {
        // Update comment count on button
        const commentBtn = document.querySelector(`.comment-btn[data-id="${data.postId}"]`);
        if (commentBtn) {
            const currentCount = parseInt(commentBtn.textContent.trim()) || 0;
            commentBtn.innerHTML = `<i class="far fa-comment"></i> ${currentCount + 1}`;
        }

        // If list is visible or we want to update background
        const html = `
            <div class="comment">
                <span class="comment-user"><strong>${data.username}:</strong></span>
                <span>${escapeHtml(data.content)}</span>
            </div>
        `;

        // Remove "no comments" text if it exists
        if (list.textContent.includes('No comments yet')) list.innerHTML = '';

        list.insertAdjacentHTML('beforeend', html);
    }
});

// Start
init();
