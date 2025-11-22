// server.js 파일 전체 내용

const mysql = require('mysql2');
require('dotenv').config(); // .env 파일 로드

// 📌 1. MySQL 연결 풀 설정
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    port: process.env.DB_PORT,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
}).promise(); // Promise API 사용 설정

// 데이터베이스 연결 테스트 함수
async function testDbConnection() {
    try {
        await pool.getConnection();
        console.log("✅ MySQL 데이터베이스 연결 성공!");
    } catch (error) {
        console.error("❌ MySQL 연결 오류:", error.message);
        // 상세 오류 메시지 출력을 위해 에러 객체 자체를 출력
        console.error(error); 
    }
}

// 📌 2. Pins 테이블 생성 함수 (MySQL 공간 데이터 타입 사용)
async function createPinTable() {
    const createTableQuery = `
        CREATE TABLE IF NOT EXISTS Pins (
            pin_id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            title VARCHAR(255) NOT NULL,
            description TEXT,
            category_id INT,
            
            -- MySQL 공간 데이터 타입 사용 (위도/경도)
            location POINT NOT NULL SRID 4326, 
            
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            
            -- 위치 기반 검색 성능을 위한 공간 인덱스 추가
            SPATIAL INDEX(location)
        );
    `;

    try {
        await pool.query(createTableQuery);
        console.log("✅ Pins 테이블 확인/생성 완료!");
    } catch (error) {
        console.error("❌ Pins 테이블 생성 오류:", error.message);
    }
}

// 📌 3. 서버 시작 시 DB 및 테이블 함수 호출
testDbConnection(); 
createPinTable(); 

// --- Express & Socket.IO 서버 설정 ---

const express = require('express');
const http = require('http');
const { Server } = require("socket.io");

const app = express();
const port = 3000;

app.use(express.json()); 
const server = http.createServer(app); 

const io = new Server(server, {
  cors: {
    origin: "*", 
    methods: ["GET", "POST"]
  }
});

app.get('/', (req, res) => {
  res.send('지도 교류 서버가 작동 중입니다!');
});

// Socket.IO 연결 로직
io.on('connection', (socket) => {
  console.log(`새로운 소켓 연결 ID: ${socket.id}`);

  socket.on('pin_data_submitted', (pinData) => {
    console.log('핑 데이터 수신:', pinData);
    io.emit('new_pin_created', pinData);
  });

  socket.on('disconnect', () => {
    console.log(`소켓 연결 해제: ${socket.id}`);
  });
});

// 서버 리스닝 시작
server.listen(port, () => {
  console.log(`Express & Socket.IO 서버가 http://localhost:${port} 에서 실행 중입니다.`);
});