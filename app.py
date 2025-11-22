# app.py
from flask import Flask, request, jsonify
from flask_cors import CORS
import mysql.connector
from mysql.connector import Error

app = Flask(__name__)
CORS(app)  # 다른 주소(프론트엔드)에서 오는 요청 허용

# ==========================================
# 1. 데이터베이스 설정 (본인 비번으로 수정 필수!)
# ==========================================
db_config = {
    'host': 'localhost',
    'user': 'root',          # 보통 초기 아이디는 root
    'password': '20001214', # 설치할 때 설정한 MySQL 비밀번호 입력!
    'database': 'map_db'
}

def get_db_connection():
    try:
        conn = mysql.connector.connect(**db_config)
        return conn
    except Error as e:
        print(f"DB 연결 오류: {e}")
        return None

# ==========================================
# 2. API 기능 구현
# ==========================================

# [기능 1] 핑 데이터 가져오기 (조회)
# 요청 예시: /api/pings?minLat=35.1&maxLat=35.2...&categories=음식점,관광지
@app.route('/api/pings', methods=['GET'])
def get_pings():

	if not (request.args.get('minLat') and request.args.get('maxLat') and 
            request.args.get('minLng') and request.args.get('maxLng')):
        print("경계 좌표가 누락되어 빈 응답 반환.")
        return jsonify([])

    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    # 1. 쿼리 파라미터 받기 (지도 범위, 필터)
    min_lat = request.args.get('minLat')
    max_lat = request.args.get('maxLat')
    min_lng = request.args.get('minLng')
    max_lng = request.args.get('maxLng')
    categories = request.args.get('categories') # 쉼표로 구분된 문자열
    hashtag_filter = request.args.get('hashtag') # 특정 해시태그 검색 시

    # NoneType 오류 방지 코드 추가 
    if not (min_lat and max_lat and min_lng and max_lng):
        print("경계 좌표가 누락되어 빈 응답 반환.")
        return jsonify([])
    
    # 2. 줌 레벨 체크 (범위가 너무 넓으면 데이터 안 보냄)
    # 위도 차이가 0.5도 이상(대략 50km)이면 핑 숨김 처리 (성능 최적화)
    if float(max_lat) - float(min_lat) > 0.5:
        return jsonify([])

    # 3. SQL 쿼리 만들기 (동적 쿼리)
    query = """
        SELECT p.id, p.lat, p.lng, p.category, p.ip_address, p.created_at, 
           p.title, p.description, -- 🌟 title과 description 추가
           GROUP_CONCAT(h.tag_name) as tags 
    FROM pings p
    LEFT JOIN ping_hashtags ph ON p.id = ph.ping_id
    LEFT JOIN hashtags h ON ph.hashtag_id = h.id
    WHERE p.lat BETWEEN %s AND %s 
      AND p.lng BETWEEN %s AND %s
    """
    params = [min_lat, max_lat, min_lng, max_lng]

    # 카테고리 필터 적용
    if categories:
        cat_list = categories.split(',')
        # 카테고리가 여러 개일 수 있어서 IN 구문 사용
        placeholders = ','.join(['%s'] * len(cat_list))
        query += f" AND p.category IN ({placeholders})"
        params.extend(cat_list)

    # 해시태그 필터 적용 (특정 태그가 있는 핑만)
    if hashtag_filter:
        # 서브쿼리를 사용해 해당 해시태그를 가진 ping_id만 골라냄
        query += """ AND p.id IN (
            SELECT ph_sub.ping_id FROM ping_hashtags ph_sub
            JOIN hashtags h_sub ON ph_sub.hashtag_id = h_sub.id
            WHERE h_sub.tag_name = %s
        )"""
        params.append(hashtag_filter)

    query += " GROUP BY p.id" # 중복 제거 및 태그 합치기

    cursor.execute(query, params)
    pings = cursor.fetchall()
    
    cursor.close()
    conn.close()
    
    # 4. 결과 가공 (IP는 익명 처리)
    for ping in pings:
        # tags가 문자열로 합쳐져 있으므로 다시 리스트로 변환
        if ping['tags']:
            ping['tags'] = ping['tags'].split(',')
        else:
            ping['tags'] = []
        
        # 작성자 본인 확인용 (나중에 프론트엔드에서 사용)
        user_ip = request.remote_addr
        ping['is_mine'] = (ping['ip_address'] == user_ip)
        
        # 개인정보 보호를 위해 IP 주소는 클라이언트에 보내지 않거나 가림
        ping['ip_address'] = "익명 ㅇㅇ"

    return jsonify(pings)

# [기능 2] 핑 찍기 (저장)
@app.route('/api/pings', methods=['POST'])
def create_ping():
    data = request.json
    user_ip = request.remote_addr  # 사용자 IP 자동 감지
    
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # 1. 핑 정보 저장
        sql_ping = "INSERT INTO pings (lat, lng, category, ip_address, title, description) VALUES (%s, %s, %s, %s, %s, %s)"
        cursor.execute(sql_ping, (data['lat'], data['lng'], data['category'], user_ip, data['title'], data['description']))
        ping_id = cursor.lastrowid # 방금 생성된 ID

        # 2. 해시태그 처리 (복잡한 부분: 있으면 ID 가져오고, 없으면 생성)
        if 'tags' in data and data['tags']:
            tags = data['tags'] # 예: ["#맛집", "#데이트"]
            for tag in tags:
                tag = tag.strip()
                # 태그가 이미 있는지 확인
                cursor.execute("SELECT id FROM hashtags WHERE tag_name = %s", (tag,))
                result = cursor.fetchone()
                
                if result:
                    tag_id = result[0]
                else:
                    # 없으면 새로 생성
                    cursor.execute("INSERT INTO hashtags (tag_name) VALUES (%s)", (tag,))
                    tag_id = cursor.lastrowid
                
                # 핑과 태그 연결
                cursor.execute("INSERT INTO ping_hashtags (ping_id, hashtag_id) VALUES (%s, %s)", (ping_id, tag_id))

        conn.commit() # 최종 저장
        return jsonify({"message": "성공적으로 핑이 찍혔습니다!", "id": ping_id}), 201

    except Exception as e:
        conn.rollback() # 에러 나면 취소
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()

# [기능 3] 핑 삭제 (권한 확인)
@app.route('/api/pings/<int:ping_id>', methods=['DELETE'])
def delete_ping(ping_id):
    user_ip = request.remote_addr
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 내 IP와 DB의 IP가 같은지 확인
    cursor.execute("SELECT ip_address FROM pings WHERE id = %s", (ping_id,))
    result = cursor.fetchone()
    
    if not result:
        return jsonify({"error": "존재하지 않는 핑입니다."}), 404
        
    if result[0] != user_ip:
        return jsonify({"error": "본인이 작성한 핑만 삭제할 수 있습니다."}), 403
    
    # 삭제 실행
    cursor.execute("DELETE FROM pings WHERE id = %s", (ping_id,))
    conn.commit()
    
    cursor.close()
    conn.close()
    
    return jsonify({"message": "삭제되었습니다."})

if __name__ == '__main__':
    app.run(debug=True, port=5000)