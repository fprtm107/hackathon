/* schema.sql */

/* 1. 데이터베이스 생성 및 선택 */
CREATE DATABASE IF NOT EXISTS map_db;
USE map_db;

/* 2. 핑 정보를 저장하는 테이블 (메인) */
CREATE TABLE IF NOT EXISTS pings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lat DECIMAL(10, 8) NOT NULL,        /* 위도 */
    lng DECIMAL(11, 8) NOT NULL,        /* 경도 */
    category ENUM('음식점', '관광지', '비지니스', '기타') NOT NULL,
    ip_address VARCHAR(45) NOT NULL,    /* 작성자 IP (수정/삭제 권한용) */
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

/* 3. 해시태그 목록 테이블 (중복 방지) */
CREATE TABLE IF NOT EXISTS hashtags (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tag_name VARCHAR(50) UNIQUE NOT NULL /* 태그 내용 (예: #맛집) */
);

/* 4. 핑과 해시태그를 연결하는 테이블 (다대다 관계) */
CREATE TABLE IF NOT EXISTS ping_hashtags (
    ping_id INT,
    hashtag_id INT,
    FOREIGN KEY (ping_id) REFERENCES pings(id) ON DELETE CASCADE,
    FOREIGN KEY (hashtag_id) REFERENCES hashtags(id),
    PRIMARY KEY (ping_id, hashtag_id)
);