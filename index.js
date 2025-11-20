const express = require("express");
const http = require("http");
const app = express();

const io = require("socket.io")(8900, {
  cors: {
    origin: "http://localhost:3000", // Your React app URL
    methods: ["GET", "POST"]
  }
});

let users = [];

const addUser = (userId, socketId) => {
  // Remove user if they already exist (to handle reconnections)
  users = users.filter((user) => user.userId !== userId);
  users.push({ userId, socketId });
  console.log(`User ${userId} connected with socket ${socketId}`);
};

const removeUser = (socketId) => {
  users = users.filter((user) => user.socketId !== socketId);
  console.log(`User with socket ${socketId} disconnected`);
};

const getUser = (userId) => {
  return users.find((user) => user.userId === userId);
};

io.on("connection", (socket) => {
  console.log("A user connected to messaging server:", socket.id);

  // Handle user connection for messaging
  socket.on("addUser", (userId) => {
    addUser(userId, socket.id);
    io.emit("getUsers", users);
    console.log("Current users:", users.map(u => u.userId));
  });


    // === ADD THESE NEW EVENTS FOR DISCUSSIONS ===

  // Join group room for real-time discussions
  socket.on("join-group", (groupId) => {
    socket.join(`group-${groupId}`);
    console.log(`User joined group room: group-${groupId}`);
  });

  // Leave group room
  socket.on("leave-group", (groupId) => {
    socket.leave(`group-${groupId}`);
    console.log(`User left group room: group-${groupId}`);
  });

  // New discussion created
  socket.on("new-discussion", ({ groupId, discussion }) => {
    console.log(`New discussion in group ${groupId}:`, discussion.title);
    socket.to(`group-${groupId}`).emit("discussion-added", discussion);
  });

  // New reply added to discussion
  socket.on("new-reply", ({ groupId, discussionId, reply }) => {
    console.log(`New reply in discussion ${discussionId} in group ${groupId}`);
    socket.to(`group-${groupId}`).emit("reply-added", {
      discussionId,
      reply
    });
  });

  // Discussion deleted
  socket.on("delete-discussion", ({ groupId, discussionId }) => {
    console.log(`Discussion ${discussionId} deleted from group ${groupId}`);
    socket.to(`group-${groupId}`).emit("discussion-deleted", discussionId);
  });
  socket.on("delete-discussion", (data) => {
  socket.to(data.groupId).emit("discussion-deleted", data.discussionId);
});

socket.on("delete-reply", (data) => {
  socket.to(data.groupId).emit("reply-deleted", {
    discussionId: data.discussionId,
    replyId: data.replyId
  });
});


// In your socket server (the same file running on port 8900)

// === ADD THESE COMMUNITY EVENTS ===

// Join community room
socket.on("join-community", () => {
  socket.join('community');
  console.log(`User joined community room`);
});

// Leave community room
socket.on("leave-community", () => {
  socket.leave('community');
  console.log(`User left community room`);
});

// Join specific post room for realtime replies
socket.on("join-post", (postId) => {
  socket.join(`post-${postId}`);
  console.log(`User joined post room: post-${postId}`);
});

// Leave post room
socket.on("leave-post", (postId) => {
  socket.leave(`post-${postId}`);
  console.log(`User left post room: post-${postId}`);
});

// New post created
socket.on("new-post", (post) => {
  console.log(`New post created:`, post.title);
  socket.to('community').emit("post-added", post);
});

// New reply added to post
socket.on("new-reply", ({ postId, reply }) => {
  console.log(`New reply in post ${postId}`);
  socket.to(`post-${postId}`).emit("reply-added", {
    postId,
    reply
  });
});

// Post deleted
socket.on("delete-post", (postId) => {
  console.log(`Post ${postId} deleted`);
  socket.to('community').emit("post-deleted", postId);
});

// Reply deleted
socket.on("delete-reply", ({ postId, replyId }) => {
  console.log(`Reply ${replyId} deleted from post ${postId}`);
  socket.to(`post-${postId}`).emit("reply-deleted", {
    postId,
    replyId
  });
});

// Post liked
socket.on("post-liked", ({ postId, likes }) => {
  console.log(`Post ${postId} liked, total likes: ${likes}`);
  socket.to(`post-${postId}`).emit("post-likes-updated", {
    postId,
    likes
  });
});

// Reply liked
socket.on("reply-liked", ({ postId, replyId, likes }) => {
  console.log(`Reply ${replyId} liked, total likes: ${likes}`);
  socket.to(`post-${postId}`).emit("reply-likes-updated", {
    postId,
    replyId,
    likes
  });
});
  
  // Send and get message - FIXED: Include conversationId
  socket.on("sendMessage", ({ senderId, receiverId, text, conversationId }) => {
    console.log(`Message from ${senderId} to ${receiverId} in conversation ${conversationId}: ${text}`);
    
    const user = getUser(receiverId);
    if (user && user.socketId) {
      io.to(user.socketId).emit("getMessage", {
        senderId,
        text,
        conversationId, // IMPORTANT: Send conversationId
        createdAt: Date.now(),
      });
      console.log(`Message delivered to ${receiverId}`);
    } else {
      console.log(`User ${receiverId} not found or offline`);
    }
  });

  // Typing indicators
  socket.on("typing", ({ conversationId, userId, username }) => {
    console.log(`${username} is typing in conversation ${conversationId}`);
    socket.broadcast.emit("userTyping", {
      conversationId,
      userId,
      username
    });
  });

  socket.on("stopTyping", ({ conversationId, userId }) => {
    console.log(`${userId} stopped typing in conversation ${conversationId}`);
    socket.broadcast.emit("userStopTyping", {
      conversationId,
      userId
    });
  });

  // Handle disconnection
  socket.on("disconnect", () => {
    console.log("User disconnected from messaging:", socket.id);
    removeUser(socket.id);
    io.emit("getUsers", users);
  });
});

console.log("Socket server running on port 8900");