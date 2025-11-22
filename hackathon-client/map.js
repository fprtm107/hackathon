// ==========================================
// 1. 초기 설정 및 DOM 요소 가져오기
// ==========================================
const initialCoords = [37.5665, 126.9780];
const initialZoom = 13;

// 요소 가져오기
const infoBox = document.getElementById('pin-info-box');
const pinCoordsDisplay = document.getElementById('pin-coords'); 
const pinUserInfo = document.getElementById('pin-user-info');   
const btnClose = document.getElementById('btn-close');

const btnSearchToggle = document.getElementById('btn-search-toggle');
const tagContainer = document.getElementById('tag-container');
const searchInputContainer = document.getElementById('search-input-container');
const tagSearchInput = document.getElementById('tag-search-input');
const btnDirectSearch = document.getElementById('btn-direct-search');
const btnClearSearch = document.getElementById('btn-clear-search');
const recentSearchContainer = document.getElementById('recent-search-container');
const recentTagList = document.getElementById('recent-tag-list');

let tagButtons = document.querySelectorAll('.tag-btn');

const modal = document.getElementById('pin-input-modal');
const modalConfirmBtn = document.getElementById('modal-confirm-btn');
const modalCancelBtn = document.getElementById('modal-cancel-btn');
const pinNameInput = document.getElementById('pin-name');
const pinDescInput = document.getElementById('pin-desc-input');
const pinTagInput = document.getElementById('pin-tag-input');
const pinImageInput = document.getElementById('pin-image-input');
const imagePreview = document.getElementById('image-preview');

const btnAddPin = document.getElementById('btn-add-pin');
const btnFavorite = document.getElementById('btn-favorite'); 
const btnShare = document.getElementById('btn-share');       
const btnRemovePin = document.getElementById('btn-remove-pin'); 

// 상태 변수
let currentClickLatlng = null; 
let tempMarker = null; 
let savedPins = []; 
let currentActiveFilter = null; 
let currentSelectedPin = null;
let recentSearches = [];
const MAX_RECENT_SEARCHES = 5;

// ==========================================
// 태그 컨테이너 드래그 스크롤 기능 
// ==========================================
const slider = document.getElementById('tag-container');
let isDown = false;
let startX;
let scrollLeft;

slider.addEventListener('mousedown', (e) => {
    isDown = true;
    slider.classList.add('active'); 
    startX = e.pageX - slider.offsetLeft;
    scrollLeft = slider.scrollLeft;
});
slider.addEventListener('mouseleave', () => {
    isDown = false;
    slider.classList.remove('active');
});
slider.addEventListener('mouseup', () => {
    isDown = false;
    slider.classList.remove('active');
});
slider.addEventListener('mousemove', (e) => {
    if (!isDown) return; 
    e.preventDefault(); 
    const x = e.pageX - slider.offsetLeft;
    const walk = (x - startX);
    slider.scrollLeft = scrollLeft - walk;
});


// ==========================================
// 2. 아이콘 정의
// ==========================================
const blueIcon = new L.Icon({
    iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
});

const goldIcon = new L.Icon({
    iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-gold.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
});

// ==========================================
// 3. 지도 초기화
// ==========================================
var map = L.map('map').setView(initialCoords, initialZoom);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);


// ==========================================
// 4. 초기 데이터 및 로드 함수 (API 호출)
// ==========================================

async function fetchPinsFromServer() {

    try {
        const bounds = map.getBounds();
        // 🌟 Flask 서버 포트 5000 사용
        const url = `http://13.60.222.72:8080/api/pings?minLat=${bounds.getSouth()}&maxLat=${bounds.getNorth()}&minLng=${bounds.getWest()}&maxLng=${bounds.getEast()}`;

        const response = await fetch(url);
        if (!response.ok) {
            throw new Error('API 호출 실패');
        }

        const pins = await response.json();

        // 기존 핀을 모두 제거
        savedPins.forEach(p => map.removeLayer(p.marker));
        savedPins = [];

        // 서버에서 받은 데이터로 핀 생성
        pins.forEach(data => {
            // Flask 서버의 필드명에 맞게 조정 (lat, lng 사용)
            createPin({
                name: data.title || `Pin ${data.id}`, // DB에 title 필드가 없다면 임시로 사용
                description: data.description,
                tags: data.tags ? data.tags.join(' ') : "", // 태그 배열을 문자열로
                lat: data.lat, 
                lng: data.lng,
                image: "", // 이미지 기능은 현재 미구현
                id: data.id // DB ID 저장
            }); 
        });

    } catch (error) {
        console.error("핀 데이터 로드 오류:", error);
        alert("서버에서 핀 데이터를 가져오는데 실패했습니다. (API 확인)");
    }
}

// 지도 이동 및 확대/축소 시 핀을 다시 로드하도록 이벤트 추가
map.on('moveend', fetchPinsFromServer);

// 초기 로드 시 핀 가져오기
fetchPinsFromServer();


function createPin(data) {
    const latlng = [data.lat, data.lng];
    const marker = L.marker(latlng, { icon: blueIcon }).addTo(map);
    
    let popupContent = `<b>${data.name}</b><br>태그: ${data.tags}`;
    if (data.image) {
        popupContent += `<br><img src="${data.image}" style="width:100px; border-radius:4px; margin-top:4px;">`;
    }
    marker.bindPopup(popupContent);
    
    const pinData = { 
        name: data.name, 
        description: data.description || "",
        tags: data.tags, 
        latlng: { lat: data.lat, lng: data.lng }, 
        marker: marker,
        image: data.image,
        isFavorite: false,
        id: data.id // DB ID 저장
    };
    savedPins.push(pinData);
    
    marker.on('click', function() {
        currentSelectedPin = pinData;
        
        pinCoordsDisplay.textContent = data.name;
        let infoHTML = "";
        if(data.description) infoHTML += `${data.description}<br>`;
        infoHTML += `<span style="color:#007bff;">${data.tags || ''}</span>`;
        if(data.image) {
            infoHTML += `<br><img src="${data.image}" style="max-width:100%; max-height:150px; border-radius:8px; margin-top:10px;">`;
        }
        pinUserInfo.innerHTML = infoHTML;

        btnAddPin.style.display = 'none';
        btnFavorite.style.display = 'inline-block';
        btnShare.style.display = 'inline-block';
        btnRemovePin.style.display = 'inline-block';
        
        updateFavoriteButtonUI();
        infoBox.classList.remove('hidden');
    });
}

function updateFavoriteButtonUI() {
    if(currentSelectedPin && currentSelectedPin.isFavorite) {
        btnFavorite.textContent = "★ 즐겨찾기 해제";
        btnFavorite.style.backgroundColor = "#fff3cd";
    } else {
        btnFavorite.textContent = "⭐ 즐겨찾기";
        btnFavorite.style.backgroundColor = "#ffffff";
    }
}

// ==========================================
// 5. 헬퍼 함수들
// ==========================================
function cleanupTempState() {
    if (tempMarker) {
        map.removeLayer(tempMarker);
        tempMarker = null;
    }
    map.getContainer().classList.remove('map-pending');
    
    pinNameInput.value = '';
    pinDescInput.value = '';
    pinTagInput.value = '';
    pinImageInput.value = '';
    imagePreview.classList.add('hidden');
    imagePreview.src = '#';
    
    currentSelectedPin = null;
}

function addRecentSearch(tag) {
    if (!tag) return;
    const normalizedTag = tag.startsWith('#') ? tag : '#' + tag;
    
    recentSearches = recentSearches.filter(t => t !== normalizedTag);
    recentSearches.unshift(normalizedTag);
    if (recentSearches.length > MAX_RECENT_SEARCHES) recentSearches.pop();
    
    updateRecentSearchUI();
}

function updateRecentSearchUI() {
    recentTagList.innerHTML = '';
    if (recentSearches.length > 0) {
        recentSearchContainer.classList.remove('hidden');
        recentSearches.forEach(tag => {
            const btn = document.createElement('button');
            btn.className = 'tag-btn recent-tag-btn';
            btn.textContent = tag;
            btn.dataset.tag = tag.replace('#', '');
            btn.addEventListener('click', function() {
                const t = this.dataset.tag;
                filterPinsByTag(t);
                // 최근 검색 기록 클릭 시에는 검색창을 비웁니다.
                tagSearchInput.value = '';
                btnClearSearch.classList.add('hidden');
            });
            recentTagList.appendChild(btn);
        });
    } else {
        recentSearchContainer.classList.add('hidden');
    }
}

function filterPinsByTag(filterTag) {
    const normalizedFilter = filterTag ? filterTag.replace('#', '').trim() : null;
    
    // 스타일 초기화
    document.querySelectorAll('.tag-btn').forEach(btn => btn.classList.remove('active'));
    
    if (currentActiveFilter === normalizedFilter) {
        currentActiveFilter = null; 
    } else {
        currentActiveFilter = normalizedFilter;
        // 태그 버튼 활성화 표시
        if (normalizedFilter) {
            const targets = document.querySelectorAll(`.tag-btn[data-tag="${normalizedFilter}"]`);
            targets.forEach(t => t.classList.add('active'));
        }
    }

    // 지도 마커 필터링
    savedPins.forEach(pin => {
        const pinTags = pin.tags.split(' ').map(t => t.replace('#', '').trim());
        const shouldShow = !currentActiveFilter || pinTags.includes(currentActiveFilter);
        
        if (shouldShow) pin.marker.addTo(map);
        else map.removeLayer(pin.marker);
    });
}

// ==========================================
// 6. 이벤트 리스너
// ==========================================

// A. 지도 클릭
map.on('click', function(e) {
    cleanupTempState();
    currentClickLatlng = e.latlng;
    
    // 임시 마커 (파란색 원)
    const tempIcon = L.divIcon({
        className: 'temp-marker-icon',
        html: '<div style="background-color:#007bff; width:14px; height:14px; border-radius:50%; border:3px solid white; box-shadow:0 0 5px rgba(0,0,0,0.5);"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
    });
    tempMarker = L.marker(e.latlng, { icon: tempIcon }).addTo(map);
    map.getContainer().classList.add('map-pending');
    
    pinCoordsDisplay.textContent = "새로운 장소";
    pinUserInfo.innerHTML = "이곳에 핀을 찍으시겠습니까?";
    btnAddPin.style.display = 'inline-block';
    btnFavorite.style.display = 'none';
    btnShare.style.display = 'none';
    btnRemovePin.style.display = 'none';
    
    infoBox.classList.remove('hidden');
    modal.classList.add('hidden');
});

// B. 핀 찍기 버튼
btnAddPin.addEventListener('click', function() {
    if (!currentClickLatlng) return;
    modal.classList.remove('hidden');
    infoBox.classList.add('hidden');
});

// C. 이미지 미리보기
pinImageInput.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(evt) {
            imagePreview.src = evt.target.result;
            imagePreview.classList.remove('hidden');
        }
        reader.readAsDataURL(file);
    } else {
        imagePreview.src = '#';
        imagePreview.classList.add('hidden');
    }
});

// D. 저장 (API 호출)
modalConfirmBtn.addEventListener('click', async function() { 
    const name = pinNameInput.value.trim();
    if (!name) { alert("장소명을 입력해주세요."); return; }
    
    // 🌟 Flask 서버의 필드명 및 형식에 맞게 데이터 준비
    const pinData = {
        title: name, // 장소명 (title) 추가
        description: pinDescInput.value.trim(), // 설명 (description) 추가
        lat: currentClickLatlng.lat, 
        lng: currentClickLatlng.lng, 
        category: '음식점', 
        tags: pinTagInput.value.trim().split(' ').filter(t => t.startsWith('#')),
    };
    
    try {
        // 서버의 핑 등록 API (POST /api/pings) 호출 (포트 5000)
        const response = await fetch('http://13.60.222.72:8080/api/pings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(pinData)
        });
        
        if (!response.ok) {
             const errorData = await response.json();
             throw new Error(`핑 등록 실패: ${errorData.error || response.statusText}`);
        }
        
        const result = await response.json();
        
        console.log("핑이 서버에 성공적으로 저장되었습니다. ID:", result.id);
        
        // 🌟 등록 성공 후 직접 핀을 지도에 추가하고 알림을 표시
        createPin({
            name: pinData.title,
            description: pinData.description,
            tags: pinTagInput.value.trim(),
            lat: pinData.lat,
            lng: pinData.lng,
            image: "",
            id: result.id
        });
        
        alert(`핑 등록 완료: ${name}`);

        cleanupTempState();
        modal.classList.add('hidden');
        infoBox.classList.add('hidden');
        
    } catch (error) {
        console.error("핑 등록 실패:", error);
        alert(`핑 등록 중 오류가 발생했습니다. 서버 상태를 확인하세요. 오류: ${error.message}`);
    }
});

// E. 취소
modalCancelBtn.addEventListener('click', () => {
    modal.classList.add('hidden');
    cleanupTempState();
});
btnClose.addEventListener('click', () => {
    infoBox.classList.add('hidden');
    cleanupTempState();
});

// F. 제거
btnRemovePin.addEventListener('click', async () => {
    if(currentSelectedPin && confirm("정말 이 핀을 삭제하시겠습니까?")) {
        try {
            // 🌟 핑 삭제 API 호출 (DELETE /api/pings/{id})
            const response = await fetch(`http://13.60.222.72:8080/api/pings/${currentSelectedPin.id}`, {
                method: 'DELETE'
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(`삭제 실패: ${errorData.error || response.statusText}`);
            }

            // 프론트엔드에서 핀 제거
            map.removeLayer(currentSelectedPin.marker);
            savedPins = savedPins.filter(p => p.id !== currentSelectedPin.id);
            infoBox.classList.add('hidden');
            currentSelectedPin = null;

            alert("성공적으로 삭제되었습니다.");

        } catch (error) {
            console.error("핑 삭제 실패:", error);
            alert(`핑 삭제 중 오류가 발생했습니다. 권한을 확인하세요. 오류: ${error.message}`);
        }
    }
});


// G. 즐겨찾기 (로컬 기능)
btnFavorite.addEventListener('click', () => {
    if(currentSelectedPin) {
        currentSelectedPin.isFavorite = !currentSelectedPin.isFavorite;
        if (currentSelectedPin.isFavorite) {
            currentSelectedPin.marker.setIcon(goldIcon);
        } else {
            currentSelectedPin.marker.setIcon(blueIcon);
        }
        updateFavoriteButtonUI();
    }
});

// H. 공유하기 (단순 알림)
btnShare.addEventListener('click', () => {
    alert("공유하기 기능은 아직 구현되지 않았습니다.");
});

// I. 검색 토글
btnSearchToggle.addEventListener('click', () => {
    const isHidden = searchInputContainer.classList.contains('hidden');
    if (isHidden) {
        searchInputContainer.classList.remove('hidden');
        tagContainer.classList.remove('hidden');
        if(recentSearches.length > 0) recentSearchContainer.classList.remove('hidden');
    } else {
        searchInputContainer.classList.add('hidden');
        tagContainer.classList.add('hidden');
        recentSearchContainer.classList.add('hidden');
    }
});

// J. 대표 태그 클릭 (로컬 필터링)
document.querySelectorAll('#tag-container .tag-btn').forEach(btn => {
    btn.addEventListener('click', function() {
        tagSearchInput.value = '';
        btnClearSearch.classList.add('hidden');
        filterPinsByTag(this.dataset.tag);
    });
});

// K. 검색창 입력 ('X' 버튼 표시)
tagSearchInput.addEventListener('input', function() {
    if(this.value.length > 0) btnClearSearch.classList.remove('hidden');
    else btnClearSearch.classList.add('hidden');
});

// L. 'X' 버튼 클릭 (초기화)
btnClearSearch.addEventListener('click', function() {
    tagSearchInput.value = '';
    this.classList.add('hidden');
    filterPinsByTag(null);
});

// M. 직접 검색 실행 (로컬 필터링)
btnDirectSearch.addEventListener('click', function() {
    const val = tagSearchInput.value.trim();
    if(val) {
        addRecentSearch(val); 
        filterPinsByTag(val);
    } else {
        filterPinsByTag(null);
    }
});

tagSearchInput.addEventListener('keypress', (e) => {
    if(e.key === 'Enter') btnDirectSearch.click();
});
