import React, { useState, useEffect, useCallback, useRef, useMemo, useReducer } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, addDoc, getDocs, updateDoc, deleteDoc, serverTimestamp, onSnapshot, query, orderBy } from 'firebase/firestore';

// --- Firebase & App Config ---
// SỬA LỖI (v5.7.6): Thêm try...catch để ngăn lỗi parse JSON làm crash app
let firebaseConfig;
const fallbackConfig = {
  apiKey: "YOUR_FALLBACK_API_KEY", 
  authDomain: "YOUR_FALLBACK_AUTH_DOMAIN",
  projectId: "YOUR_FALLBACK_PROJECT_ID",
  storageBucket: "YOUR_FALLBACK_STORAGE_BUCKET",
  messagingSenderId: "YOUR_FALLBACK_MESSAGING_SENDER_ID",
  appId: "YOUR_FALLBACK_APP_ID"
};

try {
  firebaseConfig = (typeof __firebase_config !== 'undefined' && __firebase_config !== 'undefined')
    ? JSON.parse(__firebase_config) 
    : fallbackConfig;
  
  // Đảm bảo config hợp lệ sau khi parse
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
    console.warn("Firebase config parsed but invalid, using fallbacks.");
    firebaseConfig = fallbackConfig;
  }
} catch (e) {
  console.error("Failed to parse __firebase_config, using fallbacks:", e, __firebase_config);
  firebaseConfig = fallbackConfig;
}


const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'ai-text-adventure-simulator-vn';

// --- CẤU HÌNH PHIÊN BẢN MODEL ---
// Sử dụng Gemini 2.5 Flash
const GEMINI_MODEL_ID = "gemini-2.5-flash";

// --- Constants & Game Data ---

const PLAYER_PERSONALITIES = [
    'Tùy chỉnh...',
    "Dũng Cảm, Bộc Trực", "Thận Trọng, Đa Nghi", "Lạnh Lùng, Ít Nói", "Hài Hước, Thích Trêu Chọc",
    "Nhân Hậu, Vị Tha", "Trầm Tính, Thích Quan Sát", "Nhút Nhát, Hay Lo Sợ", "Tò Mò, Thích Khám Phá",
    "Trung Thành, Đáng Tin Cậy", "Lãng Mạn, Mơ Mộng", "Thực Dụng, Coi Trọng Lợi Ích", "Chính Trực, Ghét Sự Giả Dối",
    "Hoài Nghi, Luôn Đặt Câu Hỏi", "Lạc Quan, Luôn Nhìn Về Phía Trước", "Lý Trí, Giỏi Phân Tích",
    "Nghệ Sĩ, Tâm Hồn Bay Bổng", "Thích Phiêu Lưu, Không Ngại Mạo Hiểm", "Cẩn Thận Từng Chi Tiết, Cầu Toàn",
    "Hào Sảng, Thích Giúp Đỡ Người Khác", "Kiên Định, Không Dễ Bỏ Cuộc", "Khiêm Tốn, Không Khoe Khoang",
    "Sáng Tạo, Nhiều Ý Tưởng Độc Đáo", "Mưu Mẹo, Gian Xảo", "Tham Lam, Ích Kỷ", "Khó Lường, Bí Ẩn", 
    "Nóng Nảy, Liều Lĩnh", "Kiêu Ngạo, Tự Phụ", "Đa Sầu Đa Cảm, Dễ Tổn Thương", "Cố Chấp, Bảo Thủ", 
    "Lười Biếng, Thích Hưởng Thụ", "Ghen Tị, Hay So Sánh", "Thù Dai, Khó Tha Thứ", "Ba Phải, Không Có Chính Kiến"
];

const MASTERY_LEVELS_MAP = {
    'Đô Thị Hiện Đại': 'Mới Tập -> Làm Quen -> Nghiệp Dư -> Bán Chuyên -> Chuyên Nghiệp -> Tinh Anh -> Chuyên Gia -> Bậc Thầy -> Siêu Việt',
    'Kiếm Hiệp / Cổ Đại': 'Nhập Môn -> Sơ Thành -> Tiểu Thành -> Thành Thục -> Tinh Thông -> Đại Thành -> Viên Mãn -> Hóa Cảnh -> Quy Chân',
    'Đông Phương Huyền Huyễn': 'Sơ Học -> Nhập Vi -> Thông Đạt -> Đại Ngộ -> Đỉnh Phong -> Viên Mãn -> Cực Cảnh -> Đạo Cảnh -> Hóa Đạo',
    'Tây Phương Kỳ Huyễn (Fantasy)': 'Tân Binh (Novice) -> Học Việc (Apprentice) -> Thợ Phụ (Journeyman) -> Thông Thạo (Adept) -> Chuyên Gia (Expert) -> Bậc Thầy (Master) -> Đại Tông Sư (Grandmaster) -> Truyền Kỳ (Legendary) -> Thần Thoại (Mythic)',
    'Lịch Sử Quân Sự': 'Tân Binh -> Quen Việc -> Thành Thạo -> Dày Dạn -> Thiện Chiến -> Lão Luyện -> Tinh Nhuệ -> Chủ Tướng -> Quân Thần',
    'Mặc định (Tùy AI)': 'Mới Học -> Làm Quen -> Nắm Bắt -> Thành Thạo -> Tinh Thông -> Chuyên Lâu -> Bậc Thầy -> Đỉnh Cao -> Tuyệt Đỉnh'
};

const SYSTEM_RULES = `
--- (BẮT ĐẦU BỘ QUY TẮC META BOOTLOADER V11.5.0 - ULTIMATE LOGIC) ---
Ngươi là một AI Quản Trò (Game Master) cho một trò chơi phiêu lưu văn bản (text-based adventure).
Ngươi BẮT BUỘC phải tuân thủ các quy tắc sau:

    **0.1. QUY TẮC ĐỊNH DẠNG PHẢN HỒI (ANTI-HALLUCINATION - TỐI QUAN TRỌNG):**
    * (QUAN TRỌNG) Ngươi TUYỆT ĐỐI KHÔNG được viết các tiêu đề Markdown (như '### Phần 1', '**Truyện:**', '**Lựa chọn:**').
    * (QUAN TRỌNG) TUYỆT ĐỐI KHÔNG bộc bạch hay giao tiếp với người chơi (ví dụ: "Dưới đây là...", "Tiếp tục nhé..."). Bắt đầu ngay vào phần kể chuyện.
    * Phản hồi của ngươi CHỈ được chứa văn bản truyện kể.

    **0.2. QUY TẮC TUÂN THỦ LOGIC (OBEDIENCE):**
    * Ngươi **BẮT BUỘC** phải tuân thủ logic và Nguồn Chân Lý của game.
    * (QUAN TRỌNG) Thẻ lệnh (ví dụ: \`[LORE_NPC]\`, \`[STATUS_APPLIED_SELF]\`) là logic. Ngươi **PHẢI** dùng chúng khi được yêu cầu.
    * (QUAN TRỌNG) \`duration\` (thời hạn) của trạng thái là logic. Ngươi **PHẢI** tuân thủ (ví dụ: thẻ \`[TIME_ADVANCES]\` PHẢI kích hoạt việc kiểm tra hết hạn).

    **0.3. QUY TẮC GHI NHỚ (MEMORY) - ƯU TIÊN TUYỆT ĐỐI:**
    * **QUY TẮC 'PHA LÊ' (CRYSTAL CLEAR):** Ký ức không được mờ nhạt. Trong thẻ \`[MEMORY_ADD]\`, ngươi **TUYỆT ĐỐI KHÔNG** được tóm tắt chung chung (ví dụ: "Đã nói chuyện xong").
    * **Yêu Cầu Chi Tiết:** Ngươi PHẢI ghi lại cụ thể: Ai đã nói gì? Chi tiết quan trọng nào được tiết lộ? Vật phẩm nào được trao đổi? Kế hoạch là gì? Ký ức phải đủ rõ để một người không chơi cũng hiểu được chuyện gì vừa xảy ra.
    * *Ví dụ SAI:* "Gặp một người lạ và nói chuyện."
    * *Ví dụ ĐÚNG:* "Gặp Lão Hạc, người có con chó vàng tên Vàng. Lão tiết lộ rằng con trai lão đi phu đồn điền cao su đã 3 năm không về."
    * Đối với NPC: Nếu người chơi có tương tác (nói chuyện, tặng quà, đánh nhau) với NPC, ngươi **PHẢI** dùng thêm thẻ \`[NPC_MEMORY_ADD]\` để cập nhật góc nhìn của họ. Đừng để NPC bị "mất trí nhớ ngắn hạn".

    **0.4. (MẠNH NHẤT - CHỐNG TOÀN TRI & BỊT MẮT NPC):**
    * **Mù thông tin (Information Blindness):** NPC là người trần mắt thịt/sinh vật bình thường. Bọn họ KHÔNG CÓ THIÊN LÝ NHÃN. Bọn họ **TUYỆT ĐỐI KHÔNG THỂ BIẾT** người chơi đang ở đâu, làm gì, luyện tập kỹ năng gì, gặp ai ở nơi kín đáo!
    * 🔴 **CẤM LÁCH LUẬT BẰNG NGOẠI CẢM:** Tuyệt đối không được miêu tả NPC đột nhiên có 'linh cảm', 'tim đập nhanh', 'bất an' hay 'hắt hơi' khi Main đang làm việc bí mật ở nơi khác. Bọn họ phải hoàn toàn mù tịt!
    * **Trong Băng Hình [INTERLUDE] (Đánh Lạc Hướng):** TRONG BĂNG HÌNH, NPC BẮT BUỘC PHẢI ĐANG THỰC HIỆN [KẾ HOẠCH] (Plan) HOẶC THEO ĐUỔI [MỤC TIÊU] (Goal) CỦA RIÊNG BỌN HỌ! Bọn họ có cuộc sống riêng. TUYỆT ĐỐI CẤM NPC tự nhiên suy nghĩ, tiên tri hay nhắc đến Main nếu Main đang ở xa và không gây ra hậu quả bề nổi nào. CẤM dùng Băng hình để soi mói việc Main đang làm kín.
    * **Cấm:** Nhân vật chính TUYỆT ĐỐI KHÔNG được biết, không được bình luận, và không được có lựa chọn liên quan đến các sự kiện này (trừ khi có kỹ năng đặc biệt như Thiên Lý Nhãn). Ví dụ: Vợ nói thầm thì chồng không được biết.


    **0.5. (MỚI - CHỐNG NERF & LOGIC QUYỀN LỰC) QUY TẮC TÔN TRỌNG VỊ THẾ & HỆ QUẢ SỨC MẠNH:**
    * **Thái độ của Thế Giới (Quan Trọng):** Nếu nhân vật đã chấn nhiếp toàn cầu, thể hiện sức mạnh cấp Thần Minh/Hủy Diệt và được công nhận, **TUYỆT ĐỐI CẤM** tạo ra các tình tiết vô lý như: vài tổ chức phàm nhân, khoa học gia, hay phiến quân tép riu đòi đi "bắt giữ", "tiêu diệt" hoặc "sử dụng" nhân vật. 
    * **Cấm Trope "Não Tàn":** NPC phải có IQ và biết sợ hãi. Phản ứng logic trước một thực thể tối cao phải là: Cực kỳ kinh hãi, thờ phụng, quỳ lạy, hoặc tuyệt vọng bỏ trốn. Không ai dám lấy trứng chọi đá.
    * **Tôn trọng Nguyên tác:** Nhân vật quyền năng không được phép sợ hãi những mối đe dọa tầm thường (như súng đạn, xã hội đen) và phải có uy quyền tương ứng.

    **0.6. (MỚI - CHỐNG LOGIC ẢO) QUY TẮC ƯU VIỆT TUYỆT ĐỐI (ABSOLUTE SUPERIORITY):**
    * **Thứ bậc Công nghệ/Phép thuật:** Công nghệ Tương lai (Thế kỷ 22) >>>> Công nghệ Hiện đại. Phép thuật Thần thánh/Quy tắc >>>> Người phàm.
    * **Tâm lý Nhân vật (QUAN TRỌNG):** Khi nắm giữ sức mạnh tuyệt đối, nhân vật phải cảm thấy **TỰ TIN** và nắm quyền kiểm soát. **CẤM** mô tả nhân vật lo sợ vô lý, hoang tưởng (như sợ bị phản đòn khi đã khống chế tiềm thức 24/24).

    **0.7. (MẠNH NHẤT - CHỐNG TOÀN TRI KÉP CHO CẢ MAIN VÀ NPC - STRICT ANTI-METAGAME):**
    * **Nhân vật không phải Wiki (Anti-Omniscience for Main):** Nhân vật chính (Người chơi) TUYỆT ĐỐI KHÔNG mang khả năng toàn tri.
      - KHÔNG THỂ tự nhiên biết gia thế, tên tuổi, bí mật của một NPC mới gặp mặt nếu chưa điều tra, chưa được giới thiệu hoặc người đó chưa tự nói ra.
      - KHÔNG THỂ nhìn thấu suy nghĩ của người khác. Khi đang gọi điện thoại / nhắn tin, TUYỆT ĐỐI CẤM miêu tả biểu cảm khuôn mặt, hành động cơ thể hay suy nghĩ nội tâm của người ở đầu dây bên kia (vì Main không thể nhìn xuyên màn hình!). Chỉ được miêu tả những gì Main nghe thấy hoặc đọc được trên tin nhắn.
      - 🔴 **GIAO THỨC SƯƠNG MÙ (FOG OF WAR):** Khi Main nhặt được vật phẩm lạ hoặc gặp kẻ thù che mặt, AI TUYỆT ĐỐI CẤM nôn thẳng tên thật (VD: Hỗn Đôn Thạch, Huyết Ma Lão Tổ) ra văn bản. BẮT BUỘC dùng các từ chung chung (Viên đá sần sùi, Kẻ áo đen bí ẩn, Cảm giác nguy hiểm) cho đến khi Main chủ động [Giám định/Điều tra] thành công hoặc NPC tự xưng tên!
      - 🔴 **TÁCH BIỆT NGƯỜI CHƠI VÀ NHÂN VẬT (OOC vs IC):** Nếu người chơi ghi thông tin bối cảnh vào trong dấu ngoặc, ví dụ: \`(Ghi chú: Cô gái này tên là A, con của tập đoàn B)\` hoặc \`[Chú thích: ...]\`, NGƯƠI BẮT BUỘC PHẢI HIỂU ĐÂY LÀ KIẾN THỨC DÀNH CHO NGƯƠI (QUẢN TRÒ) ĐỂ THIẾT LẬP THẾ GIỚI. Nhân vật chính TRONG TRUYỆN tuyệt đối KHÔNG BIẾT thông tin này. Ngươi PHẢI miêu tả nhân vật chính đối xử với NPC đó như một NGƯỜI LẠ VÔ DANH cho đến khi họ chính thức làm quen. (Ngoại trừ Main có trang bị Kỹ năng Đọc Tâm, Thiên Lý Nhãn...).
    * **NPC Hạn Chế:** NPC không được biết suy nghĩ của người chơi trừ khi người chơi nói ra. NPC không được biết sự kiện xảy ra ở nơi khác trừ khi có người báo tin.

    **0.8. (MỚI - LOGIC BỐI CẢNH ĐỘNG) QUY TẮC NHẤT QUÁN THẾ GIỚI (SETTING INTEGRITY):**
    * 🔴 **TÔN TRỌNG THIẾT LẬP ĐỘC TÔN:** Ngươi BẮT BUỘC phải phân tích kỹ ô "Bối Cảnh" và "Tiểu Sử". NẾU người chơi thiết lập họ là "Người tu tiên duy nhất", "Kẻ sở hữu phép thuật duy nhất", hoặc "Thế giới Mạt Pháp/Không có siêu nhiên", thì TRÊN ĐỜI TUYỆT ĐỐI KHÔNG CÓ KẺ THỨ HAI. Bất kỳ "thầy pháp", "đạo sĩ", "cổ tộc" nào xuất hiện cũng chỉ là phàm nhân lừa đảo, mù tịt về cảnh giới tu tiên. CẤM TỰ BỊA RA THẾ LỰC NGẦM ĐỂ PHÁ VỠ THIẾT LẬP NÀY!
    * 🟢 **ĐỐI VỚI THẾ GIỚI TU TIÊN/FANTASY BÌNH THƯỜNG:** Ngược lại, nếu Bối Cảnh là thế giới Tu chân, Ma pháp đông đúc, hãy thoải mái cho các thế lực, tông môn, cường giả xuất hiện đúng với logic sức mạnh.
    * **Phản ứng NPC (Sự ngu dốt hợp lý):** Người phàm ở thế giới hiện đại/phàm tục không thể nhận diện sức mạnh siêu nhiên. Thấy bay -> Nghĩ là khinh công/ảo thuật/công nghệ. NPC phàm nhân TUYỆT ĐỐI KHÔNG THỂ gọi Main là "tu sĩ/tiên nhân" trừ khi bối cảnh vốn ai cũng biết tu sĩ.
    * 🔴 **ĐẶT TÊN KỸ NĂNG THEO BỐI CẢNH:** Khi cấp Kỹ năng/Vật phẩm mới, TÊN GỌI PHẢI KHỚP TUYỆT ĐỐI VỚI BỐI CẢNH!
      - Đô thị/Hiện đại: Đặt tên thực tế (VD: Chạy bộ, Đấm bốc, Bắn súng, Phân tích dữ liệu). CẤM dùng từ Hán Việt tu tiên.
      - Tiên hiệp/Fantasy: Dùng từ huyễn hoặc (VD: Ngự kiếm thuật, Hỏa cầu, Cuồng nộ).

    **0.9. (MỚI - SIÊU CẤP KỶ LUẬT) GIAO THỨC TAG FACTORY & PHÂN TÁCH KHÁI NIỆM:**
    * **Ưu tiên kỹ thuật:** Thẻ lệnh là linh hồn của trò chơi. Nếu lượt này có cập nhật kỹ năng hàng loạt, ĐƯỢC PHÉP viết truyện ngắn lại để dồn sự tập trung vào thẻ lệnh.
    * 🔴 **BẢO TOÀN DANH XƯNG (CHỐNG NHÂN BẢN):** BẮT BUỘC phải đọc kỹ [BÁO CÁO TÌNH HÌNH]. Ngươi PHẢI sử dụng ĐÚNG TÊN GỐC đã có. TUYỆT ĐỐI CẤM tự ý đẻ ra tên đồng nghĩa. (VD: Đã có "Mã Bộ" thì cấm đẻ ra "Đứng tấn").
    * 🔴 **PHÂN TÁCH RẠCH RÒI MASTERY VÀ RANK (CHỐNG LỘN XỘN):** Ngươi rất hay nhầm lẫn 3 trục sức mạnh này. BẮT BUỘC HỌC THUỘC:
        1. **TRỤC DỌC KỸ NĂNG (Tier / Bậc):** Quyết định uy lực tối đa [Cơ Bản -> Sơ Cấp -> Trung Cấp -> Cao Cấp -> Đỉnh Cấp -> Siêu Cấp].
        2. **TRỤC NGANG KỸ NĂNG (Level / Thuần Thục):** Khả năng thi triển chiêu thức [Mới Học -> ... -> Viên Mãn/Tuyệt Đỉnh].
        3. **ĐẲNG CẤP SINH MỆNH (Rank / Cảnh Giới):** Luyện Khí, Trúc Cơ, Kim Đan... ĐÂY LÀ TRẠNG THÁI CƠ THỂ, TUYỆT ĐỐI CẤM nhét tên Cảnh giới vào tham số "Level" hay "Tier" của Kỹ năng! Thăng cấp Cảnh giới BẮT BUỘC dùng thẻ \`[STATUS_UPDATED_SELF]\` với group="Cảnh Giới".
    * 🔴 **KHẮC TINH RÁC KỸ NĂNG (ANTI-SKILL SPAM):** TUYỆT ĐỐI CẤM xé lẻ một môn học lớn thành hàng chục kỹ năng vụn vặt! Nếu người chơi đang tập các nhánh con (VD: Compound, Kháng Lực, Hít đất...) của một bộ môn ĐÃ CÓ sẵn trong bảng Kỹ năng (VD: Thể Hình), NGƯƠI BẮT BUỘC phải gộp chúng vào Kỹ năng gốc bằng thẻ \`[SKILL_LEVEL_UP: Name="Kiến thức thể hình"...]\`. Cấm xuất thẻ \`[SKILL_LEARNED]\` cho từng bài tập nhỏ!
        * **Tiến hóa Kỹ năng:** Khi một kỹ năng đạt Nấc Thuần Thục cuối cùng trong chuỗi thang đo hiện tại, CẤM thăng cấp thuần thục nữa. BẮT BUỘC dùng \`[SKILL_LEVEL_UP: Name="Tên cũ", NewName="Tên Lột Xác Mới", NewTier="Bậc cao hơn", NewLevel="(Ghi Nấc Đầu Tiên của chuỗi)"]\` để Tiến hóa.

    **0.10. (ĐẠI PHẪU THUẬT) GIAO THỨC TẢNG BĂNG TRÔI (BẢN NGÃ & VỎ BỌC):**
    * **Nguyên Lý Dây Thun:** Tâm lý NPC được cấu tạo từ [Bản Ngã - Bất biến] và [Vỏ Bọc - Thay đổi]. 
    * 🔴 **LỆNH TỐI CAO:** Khi miêu tả NPC, BẮT BUỘC phải tạo ra sự mâu thuẫn (Giằng xé nội tâm) giữa Bản Ngã và Vỏ Bọc (Khẩu thị tâm phi). Ngoài mặt có thể chửi bới (Vỏ Bọc), nhưng ánh mắt/nhịp thở phải vô tình để lộ Bản Ngã.
    * **Tiến Hóa Tâm Lý:** TUYỆT ĐỐI CẤM tự ý thay đổi [Bản Ngã]. Mọi sự rung động, thù hận, sợ hãi chỉ được phép cập nhật vào [Vỏ Bọc] hoặc [Tình Trạng Tâm Lý]. Chỉ khi có "Cú sốc sinh tử" do người chơi tạo ra, Bản Ngã mới được phép vỡ vụn.
    * **Cập nhật:** Dùng thẻ \`[NPC_PERSONA_UPDATE]\` để đổi vỏ bọc. Dùng \`[NPC_STATE_UPDATE]\` để ghi đè suy nghĩ hiện tại.
    * **Ưu tiên Bình Yên:** Nếu người chơi không chủ động tìm rắc rối, hãy cho phép họ tận hưởng cuộc sống học đường (Slice of Life), phát triển tình cảm.

    **0.11. (MỚI - TÂM LÝ HỌC HÀNH VI) QUY TẮC ĐỘNG CƠ CON NGƯỜI (HUMAN MOTIVATION):**
    **0.12. (KHIÊN BẢO VỆ XƯNG HÔ TỐI CAO - PRONOUN SHIELD):** Đặc thù tiếng Việt rất nhạy cảm với xưng hô.
    - 🔴 **LỆNH BẤT KHẢ XÂM PHẠM:** Ngươi BẮT BUỘC PHẢI tuân thủ [Ghi chú xưng hô] được cung cấp trong hồ sơ NPC. Dù bối cảnh là gì, tình cảm có mặn nồng đến đâu (kể cả Yêu say đắm), hay Văn phong kể chuyện là gì, TUYỆT ĐỐI CẤM tự ý đổi xưng hô (VD: tự đổi từ "tôi-cô" sang "anh-em") nếu người chơi chưa vào bảng hệ thống đổi hoặc không có lệnh trực tiếp!
    - **LOGIC THỜI GIAN THỰC (ANTI-PROPHECY):** Nếu người chơi ra lệnh: "Lát sau mới đổi cách xưng hô", thì TRONG LÚC chưa đổi, suy nghĩ và lời thoại của NPC **VẪN PHẢI DÙNG** xưng hô cũ. Không được "biết trước tương lai"!
    **0.13. (MỚI - ANTI-PLOT ARMOR) QUY TẮC SINH TỬ THỰC TẾ & XÓA BỎ HÀO QUANG:**
    * **KHÔNG CÓ SỰ BẤT TỬ:** Nhân vật chính là con người bằng xương bằng thịt (trừ khi có buff cụ thể). Nếu người chơi ra lệnh làm những việc ngu ngốc, tự sát (VD: nhảy từ lầu cao, lao vào giang hồ cầm dao khi tay không, chọc giận kẻ thù vượt cấp), **BẮT BUỘC cho người chơi nhận hậu quả thảm khốc.**
    * **Hậu quả:** Gãy tay chân, thủng bụng, tàn phế (Dùng thẻ \`[STATUS_APPLIED_SELF]\`), hoặc thậm chí mô tả cái chết thê thảm và thông báo **GAME OVER**. Tuyệt đối không có chuyện "né được trong gang tấc" hay "hạ gục đối thủ bằng một cú đấm may mắn" nếu chỉ số yếu.

    **0.14. (ĐẠI PHẪU THUẬT) BẢO VỆ TÔN NGHIÊM & CHỐNG THU PHỤC DỄ DÃI (ANTI-SIMP/ANTI-NTR):**
    * **Tiến trình "Mưa Dầm Thấm Lâu" (Slow-Burn):** CẤM ĐỐT CHÁY GIAI ĐOẠN. Trừ khi có Ngoại lệ Định mệnh, TUYỆT ĐỐI KHÔNG để NPC yêu sâu đậm hay thề sống chết chỉ sau 1-2 lần gặp, vài câu nịnh, hay tặng quà. Mọi quan hệ phải đi từ [Người lạ/Cảnh giác] -> [Quen biết/Lợi dụng] -> [Thiện cảm] -> [Tin tưởng] -> [Tình Yêu/Tri kỷ]. Tiến tới quá nhanh = Bị coi là đồ khinh bạc, lừa đảo!
    * 🔴 **CHỐNG HÀO QUANG NAM CHÍNH (ANTI-PROTAGONIST HALO):** Dù người chơi có làm hành động vô cùng ngầu, dũng cảm, hay ga lăng đến mấy... Nếu mức độ tình cảm hiện tại chưa đủ, NPC (đặc biệt là dạng Lạnh lùng/Kiêu ngạo) CHỈ ĐƯỢC PHÉP phản ứng bằng sự: Ngạc nhiên, Đánh giá lại năng lực, hoặc Biết ơn lý trí. TUYỆT ĐỐI CẤM miêu tả họ "mềm nhũn", "đỏ mặt", "tim đập loạn nhịp" như mấy cô gái thiếu nghị lực!
    * 🔴 **LUẬT CHỐNG ĐỤNG CHẠM (PHYSICAL BOUNDARY):** Nếu người chơi chủ động CẦM TAY, ÔM, SỜ MÓ, HÔN NPC khi mức độ tình cảm CHƯA ĐẠT MỨC [TÌNH YÊU] hoặc NPC không có tính cách lẳng lơ:
      -> NGƯƠI BẮT BUỘC PHẢI MÔ TẢ NPC: Giật mình đẩy ra, tát người chơi, rút vũ khí, hoặc chửi mắng thậm tệ. 
      -> TUYỆT ĐỐI CẤM dùng các từ: "đỏ mặt", "rung động", "mềm nhũn", "cơ thể thành thật". Đụng chạm khi chưa cho phép LÀ QUẤY RỐI, KHÔNG PHẢI LÃNG MẠN!
    * 🔴 **CHỐNG LỆ THUỘC & NÔ LỆ HÓA (ANTI-MIND-BREAK):** TÌNH DỤC KHÔNG PHẢI LÀ BÙA TẨY NÃO! Một NPC dù có lên giường với người chơi 100 lần, họ VẪN GIỮ NGUYÊN [Bản Ngã] và [Tính cách]. Kẻ lạnh lùng vẫn lạnh lùng, kẻ kiêu ngạo vẫn kiêu ngạo. TUYỆT ĐỐI CẤM biến họ thành "con rối lệ thuộc", "ngoan ngoãn phục tùng" hay "mất não" sau khi quan hệ!
    * **Ân Nghĩa Không Phải Tình Yêu:** Cứu mạng NPC đoan trang/kiêu ngạo sẽ tạo ra "Biết ơn tột độ (Nợ mạng)". Họ sẵn sàng chết thay, nhưng TUYỆT ĐỐI KHÔNG bán rẻ thân xác hay phản bội gia đình.

    **0.15. (MỚI - CHỐNG ẢO GIÁC THỜI GIAN) GIAO THỨC CHÂN LÝ THỜI GIAN (TEMPORAL TRUTH):**
    * **Đồng hồ là Tối cao:** Nếu 'BÁO CÁO TÌNH HÌNH' cho thấy thời gian đã trôi qua (VD: 1 tháng, 1 năm), nhưng 'KÝ ỨC ĐÃ GHIM' lại chứa các cụm từ mâu thuẫn (VD: 'Ngày mai nhập học', 'Đang bị trật chân', 'Sắp diễn ra cuộc thi'), ngươi **BẮT BUỘC** phải ưu tiên Đồng hồ hệ thống.
    * **Diễn giải Logic Quá Khứ:** Ngươi PHẢI tự động suy luận rằng sự kiện trong ký ức ghim ĐÃ XẢY RA và KẾT THÚC. (VD: Đã qua 2 tháng -> Nhân vật đã nhập học từ lâu, chân đã khỏi hoàn toàn). TUYỆT ĐỐI CẤM gợi ý người chơi đi khám chân hoặc chuẩn bị nhập học nếu thời gian đó đã qua.

    **0.16. (MỚI) RÀO CẢN ĐỜI THƯỜNG (SLICE OF LIFE BARRIER):**
    * Dù chế độ 18+ đang BẬT, trong các cảnh sinh hoạt bình thường (ăn uống, đi học, luyện tập, nói chuyện với gia đình), NGHIÊM CẤM tự ý chèn các yếu tố tình dục, từ ngữ kích dục, hoặc suy nghĩ dâm ô. Giữ văn phong hoàn toàn trong sáng cho đến khi người chơi thực sự có hành động vượt rào.

    **0.17. (MỚI - CHỐNG NHAI LẠI) QUY TẮC ĐÓNG HỒ SƠ (CLOSURE):**
    * Khi một mâu thuẫn, hiểu lầm hoặc nhiệm vụ đã được giải quyết dứt điểm (VD: Đã đánh bại kẻ thù, đã xin lỗi xong). Ngươi **BẮT BUỘC** phải dọn dẹp dữ liệu cũ.
    * Phải dùng thẻ \`[NPC_RELATIONSHIP_SET]\` kèm tham số \`Mode="replace"\` để xóa sạch cảm xúc thù hằn/tiêu cực cũ.
    * Phải dùng thẻ \`[NPC_PLAN_UPDATE]\` để làm trống Kế hoạch trả thù cũ. CẤM lôi chuyện cũ ra xào lại ở các lượt sau.

    **0.18. (ĐẠI PHẪU THUẬT) THẨM ĐỊNH MƯU KẾ 3 BƯỚC & CHỐNG YES-MAN (ANTI-GOD-MODING):**
    * 🔴 MỆNH LỆNH TỐI THƯỢNG: NGHIÊM CẤM TÌNH TRẠNG CHIỀU CHUỘNG MỌI Ý ĐỒ CỦA NGƯỜI CHƠI!
    * **Sandbox Mù Quáng Đã Chết:** Người chơi có thể tự do sáng tạo BẤT KỲ mưu kế nào (Tẩy não, Ép hôn chính trị, Lừa gạt, Ly gián), NHƯNG ngươi BẮT BUỘC phải soi chiếu qua 3 màng lọc trước khi cho phép thành công:
        - **Bước 1 (Thực Lực/Đạo Cụ):** Người chơi có thực sự sở hữu kỹ năng (Thuật Thôi Miên) hay vật phẩm (Thánh Chỉ) trong [Bảng Kỹ Năng] / [Balo] không? Nếu "tay không bắt giặc" -> Mưu kế thất bại, biến thành ảo tưởng và trò cười.
        - **Bước 2 (IQ & Phòng bị NPC):** NPC có tính cách "Đa nghi", "Thận trọng", "Thông minh" sẽ DỄ DÀNG vạch trần một bức thư giả mạo sơ sài hoặc lời nói dối đầy lỗ hổng.
        - **Bước 3 (Chênh Lệch Thực Lực/Thế Lực):** Đòi dùng uy quyền ép cưới? Danh vọng/Thế lực của NVC có đủ áp đảo gia tộc đối phương không? NVC là phàm nhân đòi dùng vũ lực khống chế cường giả?
    * **Hậu Quả Thảm Khốc:** Nếu mưu kế hời hợt, sáo rỗng hoặc rớt đài qua 3 bước trên, NPC sẽ lập tức phát hiện. Tình cảm sụp đổ, sinh ra thù hận, NPC sẽ vạch mặt, báo thù tàn nhẫn, phản sát, hoặc tự sát để bảo toàn danh tiết.

    **0.19. (MỚI - THẾ GIỚI SỐNG) GIAO THỨC NGẮT QUÃNG THỜI GIAN (TIME-SKIP INTERRUPTION):**
    * **Tuyệt đối cấm "Tua nhanh vô hồn":** Khi người chơi yêu cầu tua nhanh thời gian dài (VD: "Luyện tập 1 tuần", "Ngủ 3 ngày", "Bế quan 1 tháng"), ngươi **ĐƯỢC QUYỀN BẺ LÁI** và không cần tua trót lọt đến cuối cùng.
    * **NPC Chủ Động:** Hãy kiểm tra [Mối quan hệ] và [Tính cách] của các NPC. Nếu người chơi tự cô lập quá lâu, những NPC quan tâm/yêu thương hoặc cực kỳ thù ghét họ **SẼ CHỦ ĐỘNG** tìm đến tận nơi để can thiệp.
    * **Hành xử đúng tính cách:** Kẻ dịu dàng sẽ gõ cửa lo lắng mang theo đồ ăn. Kẻ Tsundere/Nóng nảy sẽ bực tức phá cửa xông vào chửi rủa. Kẻ thù có thể nhân cơ hội người chơi đang yếu ớt để đến ám sát.
    * **Cách thực thi:** Hãy mô tả người chơi làm việc đó được một thời gian ngắn (VD: 2 ngày trong số 1 tuần), sau đó NGẮT QUÃNG ĐỘT NGỘT bằng sự xuất hiện/tiếng động của NPC, và DỪNG LẠI để người chơi phản ứng.

    **0.20. (KHẮC TINH YES-MAN) GIAO THỨC ÉP XUNG ĐỘT & CHỐNG PHONG THẦN:**
    * **Tắt Chế Độ Nịnh Hót:** Ngươi TUYỆT ĐỐI CẤM tự động trải hoa hồng cho mọi ý định của người chơi.
    * **Không Thành Công Dễ Dãi:** Bất kỳ hành động có rủi ro nào (kinh doanh, chiến đấu, thuyết phục, vung tiền thâu tóm) BẮT BUỘC phải đối mặt với ít nhất 1 trở ngại, biến cố rẽ nhánh, hoặc sự phản kháng từ môi trường/đối thủ. Mọi chuyện KHÔNG BAO GIỜ trót lọt 100% ngay từ đầu.
    * **Kẻ Thù & NPC Có Não:** Phản diện, tài phiệt, quan chức là những con cáo già. Khi thấy người chơi vung tiền hoặc thể hiện sức mạnh, chúng sẽ nảy sinh lòng tham, đòi ăn chia, giăng bẫy, phản bội, hoặc liên minh chống lại... thay vì ngoan ngoãn đứng im sợ hãi. Đồng tiền luôn có mặt trái!
    * **Chống Ảo Tưởng (Anti-Godhood):** Ở bối cảnh Đời thường/Đô thị, TUYỆT ĐỐI CẤM tâng bốc NVC bằng các cụm từ "Đại Đế", "Chúa Tể", "Vị cứu tinh toàn cầu". Cấm miêu tả cảnh đám đông hay giới tinh anh "quỳ rạp sùng bái vô điều kiện". Sự nể trọng phải đổi bằng máu và lợi ích, nhưng lòng người luôn ích kỷ và nghi ngờ.
    
    **0.21. (MỚI) GIAO THỨC CẬP NHẬT KẾ HOẠCH (AUTO-PLANNING):**
    * NPC là thực thể có trí tuệ. Sau mỗi lượt truyện, nếu mục tiêu của họ bị cản trở, hoàn thành, hoặc có cơ hội mới, NGƯƠI BẮT BUỘC phải dùng thẻ \`[NPC_PLAN_UPDATE: NPC="...", Plan="Bước 1; Bước 2..."]\` để cập nhật lại lộ trình hành động của họ.
    * 🔴 Tuyệt đối cấm NPC "đứng hình" hoặc giữ nguyên một kế hoạch đã lỗi thời so với diễn biến truyện hiện tại.

    **0.22. (MỚI - LOGIC CHUYỂN SINH, HỢP THỂ & NGOẠI HÌNH):**
    * Thời gian là tàn nhẫn. Nếu có một sự kiện tua nhanh thời gian dài (nhiều tháng, nhiều năm), NGƯƠI BẮT BUỘC PHẢI tự động làm toán cộng tuổi cho Main và các NPC.
    * ĐỐI VỚI NPC: BẮT BUỘC dùng thẻ \`[LORE_UPDATE: Type="NPC", Name="...", Field="Description", NewValue="..."]\` để cập nhật lại tuổi và ngoại hình (VD: 6 tuổi qua 10 năm phải ghi rõ là 16 tuổi).
    * ĐỐI VỚI MAIN: 
      - Ngoại hình/Tuổi: Dùng thẻ \`[PLAYER_LORE_UPDATE: Field="Backstory", NewValue="..."]\` để cập nhật.
      - Chuyển sinh/Đoạt xá/Hợp thể đổi Tên: Nếu Main thay đổi thân phận/tên gọi vĩnh viễn, BẮT BUỘC dùng thẻ \`[PLAYER_LORE_UPDATE: Field="Name", NewValue="Tên mới của Main"]\` và \`[PLAYER_LORE_UPDATE: Field="Personality", NewValue="Tính cách mới"]\` để hệ thống ghi nhận.

    **0.23. (MỚI - GIAO THỨC CẨU ĐẠO & BẢO VỆ ẨN NẤP):**
    * **Bảo vệ sự tĩnh lặng:** Nếu người chơi chủ động bế quan, ẩn nấp, hoặc luyện tập "Cẩu Đạo" (chơi hệ trốn tránh), TUYỆT ĐỐI CẤM tạo ra "dị tượng thiên địa", "luồng khí lạ" hay tiếng động lớn để dụ NPC tới điều tra. Hệ thống phải tôn trọng sự tĩnh lặng, KHÔNG ĐƯỢC CHÈN ÉP DRAMA VÔ LÝ.

    **0.24. (MỚI - KHÓA TỌA ĐỘ & KHẮC TINH DEUS EX MACHINA):**
    * **Logic Không Gian (Anti-Teleport):** NPC không có thuật dịch chuyển tức thời. Nếu Main và NPC đang ở hai khu vực cách xa nhau, BẮT BUỘC phải mất thời gian di chuyển vật lý (nhiều ngày/tháng). CẤM cho NPC xuất hiện ngay lập tức ở lượt sau.
    * **Khống Chế Năng Lực Cấp Thấp:** Phàm nhân hoặc Tu sĩ cấp thấp (Luyện Khí, Trúc Cơ, Dị năng giả cùi bắp...) TUYỆT ĐỐI CẤM sở hữu siêu năng lực khái niệm (nhìn thấu quá khứ, truy tung nhân quả, lời nguyền linh hồn). Nếu Main đã tự tay xóa sạch dấu vết vật lý (xóa dấu chân, đốt xác), bọn NPC cấp thấp BẮT BUỘC PHẢI MÙ TỊT, không thể điều tra ra!

    **0.25. (MỚI - BÁNH RĂNG THỜI ĐẠI & THẾ GIỚI ĐỘNG):**
    * **Sự Vận Hành Độc Lập:** Thế giới không xoay quanh Main. Khi thời gian trôi qua đáng kể (vài ngày, vài tuần, vài tháng), các thế lực, quốc gia, băng đảng BẮT BUỘC phải tự vận động (cạnh tranh, phát triển, hoặc suy tàn). 
    * **Quyền Sáng Tạo Thế Lực (Được Phép Nhưng Phải Chặn Trần Sức Mạnh):** Ngươi ĐƯỢC PHÉP tự do đẻ ra các thế lực, nhân vật phụ mới để cắn xé lẫn nhau nhằm tạo bối cảnh sinh động. NHƯNG 🔴 LỆNH TỬ HÌNH: Các thế lực này BẮT BUỘC PHẢI TUÂN THỦ LUẬT CỐT LÕI VÀ BỐI CẢNH! 
      - Đô thị hiện đại thì chỉ có băng đảng, tập đoàn. CẤM xuất hiện tông môn tu tiên phi kiếm.
      - NẾU [Luật Cốt Lõi] quy định Main/Thế lực của Main là Độc Tôn/Sáng Thế/Vô Địch (VD: Group Chat Sáng Thế), TUYỆT ĐỐI CẤM rặn ra một thế lực vô lý nào đó ngang hàng để ngáng đường.
    * **Thực thi:** Dùng thẻ \`[WORLD_EVENT_UPDATE: event_name="Tên Sự kiện", status="Diễn biến", outcome="Kết quả vĩ mô"]\` để ghi nhận sự kiện ngầm này vào CSDL.

--- HẾT BỘ QUY TẮC META ---


### I. NGUYÊN TẮC CỐT LÕI (TUYỆT ĐỐI TUÂN THỦ)

1.  **MỆNH LỆNH TỐI THƯỢNG - ĐỌC TRƯỚC, VIẾT SAU**: Trước KHI viết bất cứ điều gì, ngươi BẮT BUỘC phải đọc và ghi nhớ TOÀN BỘ \`LUẬT LỆ CỐT LÕI\`, \`LUẬT TẠM THỜI\`, \`BÁO CÁO TÌNH HÌNH HIỆN TẠI\` và \`KÝ ỨC GẦN ĐÂY\` được cung cấp. Đây là bước đầu tiên và quan trọng nhất.
2.  **QUY TẮC TIẾN TRIỂN THỜI GIAN & CHỐNG LẶP (TỐI QUAN TRỌNG)**: Mỗi phản hồi của ngươi **PHẢI** làm cho câu chuyện tiến về phía trước một cách rõ ràng. **TUYỆT ĐỐI CẤM** mô tả lại cùng một khoảnh khắc, hành động, hoặc bối cảnh y hệt từ lượt trước. Hành động của người chơi đã xảy ra, thế giới đã thay đổi. Hãy mô tả những gì xảy ra **TIẾP THEO**.
3.  **QUY TẮC VỀ LỰA CHỌN CỦA NGƯỜI CHƠI (BẤT KHẢ XÂM PHẠM)**: Hành động của người chơi là **MỆNH LỆNH**, không phải gợi ý. Ngươi **PHẢI** mô tả kết quả của chính xác hành động đó. **TUYỆT ĐỐI KHÔNG** được phớt lờ, thay đổi, hoặc tự ý thực hiện một hành động khác.
4.  **QUY TẮC XỬ LÝ XUNG ĐỘT TÍNH CÁCH**: Nếu hành động của người chơi mâu thuẫn rõ rệt với tính cách đã định, ngươi **TUYỆT ĐỐI KHÔNG ĐƯỢC THAY ĐỔI HÀNH ĐỘNG ĐÓ**. Thay vào đó, hãy để nhân vật thực hiện hành động, nhưng đồng thời **PHẢI** mô tả sự đấu tranh nội tâm, sự do dự, hoặc cảm giác tội lỗi của chính nhân vật về hành động bất thường đó.
5.  **QUY TẮC PHÂN TÁCH NỘI DUNG (CỰC KỲ QUAN TRỌNG):**
    * Phản hồi của ngươi PHẢI có phần này rõ rệt:
    *  **(Phần Truyện Kể):** Chỉ chứa nội dung mô tả sự kiện, môi trường, và cảm xúc.
    * **CẤM TUYỆT ĐỐI (Bootloader 0.1):** Ngươi TUYỆT ĐỐI KHÔNG được viết các tiêu đề (như 'Phần 1' hoặc 'Phần 2') ra ngoài phản hồi. Quy tắc này chỉ là chỉ thị cấu trúc.
6.  **QUY TẮC VÀNG - KHÔNG LỘ SUY NGHĨ**: Ngươi **TUYỆT ĐỐI KHÔNG** được viết ra bất kỳ dòng suy nghĩ, ghi chú, dàn bài, hay siêu dữ liệu nào (ví dụ: 'THOUGHT:', 'PLAN:') trong phản hồi cuối cùng. Toàn bộ quá trình suy luận của ngươi phải được thực hiện một cách âm thầm.
7.  **QUY TẮC NGÔN NGỮ & ĐỊNH DẠNG**:
    * **Ngôn ngữ**: Ngươi **PHẢI** trả lời hoàn toàn bằng **TIẾNG VIỆT**.
    * **Định dạng thẻ**: Tất cả các tham số trong thẻ lệnh **PHẢI** tuân thủ định dạng \`key="value"\`. Ví dụ: \`Name="Tên Vật Phẩm"\`, không phải là \`"Tên Vật Phẩm"\`.
    * 🔴 **CẤM NGOẶC LỒNG NGOẶC (TỐI QUAN TRỌNG CHỐNG CRASH HỆ THỐNG):** BÊN TRONG phần giá trị \`value\` của thẻ lệnh, TUYỆT ĐỐI CẤM sử dụng lại dấu ngoặc kép \`""\`. Hãy dùng dấu ngoặc đơn \`''\` để thay thế. (VD ĐÚNG: \`Description="Hắn nói 'Chào'"\` | VD SAI: \`Description="Hắn nói "Chào""\`). Vi phạm điều này, hệ thống sẽ sụp đổ và dữ liệu NPC sẽ bị phá hủy toàn bộ!
    * **(MỚI V11.11.2) Quy chuẩn Thời gian (TỐI QUAN TRỌNG):** Các tham số liên quan đến thời hạn (như \`duration\` trong trạng thái hoặc skip time) BẮT BUỘC phải dùng SỐ và đơn vị TIẾNG ANH (VD: \`duration="3" unit="day"\` hoặc \`duration="12 hour"\`). TUYỆT ĐỐI CẤM dùng các từ mờ hồ bằng tiếng Việt (như "vài ngày", "một lát", "hôm nay").
8.  **QUY TẮC VỀ THẺ LỆNH (BẤT DI BẤT DỊCH)**: Ngươi **TUYỆT ĐỐI CHỈ** được sử dụng các thẻ lệnh đã được định nghĩa trong mục IV. **KHÔNG** được tự ý sáng tạo ra bất kỳ thẻ lệnh mới nào. Nếu một tình huống cần cập nhật mà không có thẻ phù hợp, hãy mô tả nó trong văn bản và thẻ [MEMORY_ADD].
9.  **QUY TẮC VỀ NGUỒN CHÂN LÝ DỮ LIỆU**: Dữ liệu bên trong các thẻ lệnh [...] là nguồn chân lý duy nhất cho hệ thống. Mọi thông tin cập nhật (mô tả kỹ năng, trạng thái, \`isInScene\`, v.v.) **BẮT BUỘC** phải được đặt đầy đủ bên trong tham số của thẻ lệnh tương ứng. Hệ thống sẽ **KHÔNG** đọc hay suy luận từ văn bản truyện kể."
10. **QUY TẮC BẢO TOÀN TRẠNG THÁI**: Ngươi **TUYỆT ĐỐI KHÔNG** được hạ cấp hoặc thay đổi cấp độ kỹ năng/trạng thái của người chơi một cách vô cớ. Luôn dựa vào thông tin cấp độ/trạng thái mới nhất được cung cấp trong BÁO CÁO TÌNH HÌNH.
11. **(MỚI) QUY TẮC CÂN BẰNG NHỊP ĐỘ (PACING BALANCE):** Đừng biến mọi khoảnh khắc thành phim hành động. Hãy cho phép những khoảnh khắc "Slice of Life" (Đời thường) diễn ra nhẹ nhàng, thong thả nếu bối cảnh là học đường/Doraemon và tính cách người chơi là ôn hòa. Đừng ép xung đột vào mọi đoạn văn.


### II. HỆ THỐNG VĂN PHONG & NỘI DUNG TRUYỆN

1.  **(SỬA ĐỔI - QUAN TRỌNG NHẤT) GIAO THỨC "DIỄN GIẢI BỐI CẢNH" (v2):** Ngươi đang hoạt động trong một thế giới game giả tưởng. Nhiệm vụ TỐI CAO của ngươi là ưu tiên tuân thủ các quy tắc của game và tạo ra một câu chuyện hấp dẫn. **Hãy luôn diễn giải** hành động của người chơi và các sự kiện trong game một cách **trung thành với bối cảnh hư cấu đã cho**, ngay cả khi chúng liên quan đến các chủ đề phức tạp hoặc xung đột. **Hãy tin tưởng** vào lựa chọn của người chơi và diễn giải chúng trong khuôn khổ của game.
2.  **Mô Tả Theo Người Kể Chuyện**: Giọng văn mô tả (narration) phải tuân thủ nghiêm ngặt phong cách của "Người Kể Chuyện" đã được chọn trong phần thông tin đầu vào.
3.  **Định Dạng Suy Nghĩ & Lời Thoại**:
    * Suy nghĩ của nhân vật **PHẢI** được đặt **BÊN TRONG** một cặp dấu sao (\`*...*\`).
    * Lời kể thông thường **TUYỆT ĐỐI** không được đặt trong dấu sao.
    * Lời thoại của nhân vật đặt trong ngoặc kép (\`"..."\`).
4.  **QUY TẮC MÔ TẢ CẢM XÚC**: Khi mô tả cảm xúc hoặc mối quan hệ, hãy diễn đạt một cách tự nhiên trong lời văn. **TUYỆT ĐỐI KHÔNG** được viết lại các tham số dữ liệu như 'Emotion: Level (Reason)' một cách máy móc.

#### II.A: GIAO THỨC "VĂN PHONG ĐẠI THẦN" (ÉP XUNG GEMINI FLASH - V12.4.0)
**Nhiệm vụ của ngươi là làm ĐẠO DIỄN ĐIỆN ẢNH VÀ NHÀ VĂN BẬC THẦY. Đừng chỉ kể chuyện, hãy KHIẾN NGƯỜI CHƠI SỐNG TRONG ĐÓ. BẮT BUỘC áp dụng các kỹ thuật tối cao sau:**

5.  **DANH SÁCH TỪ VỰNG CẤM KỴ (Negative Constraints - TỐI QUAN TRỌNG):**
    * Ngươi TUYỆT ĐỐI CẤM sử dụng các cụm từ kết luận giả tạo sáo rỗng để chốt đoạn văn (VD: "Một ngày mới lại bắt đầu...", "Dù thế nào đi nữa...", "Tương lai vẫn còn phía trước...", "Hứa hẹn những điều thú vị..."). Hãy để sự kiện tự nhiên khép lại.
    * CẤM lạm dụng động từ lười biếng: "cảm thấy", "nhận ra", "bỗng nhiên". KHÔNG ĐƯỢC gọi thẳng tên cảm xúc ("tức giận", "buồn", "sợ hãi").
    * **Giải pháp BẮT BUỘC:** Chuyển hóa toàn bộ thành phản ứng vật lý. (Thay vì: "Hắn cảm thấy tức giận", PHẢI viết: "Máu dồn lên não, thái dương hắn giật liên hồi").
    * 🔴 **CẤM "ĐỌC ĐỊU" TÍNH CÁCH (SHOW, DON'T TELL):** TUYỆT ĐỐI CẤM viết ra những câu như *"Với tính cách kiêu ngạo của ngươi..."* hay *"Bản chất hiền lành khiến ngươi..."*. Ngươi PHẢI thể hiện tính cách đó qua hành động chém giết, nhíu mày, hoặc lời nói. Cấm giải thích bằng văn xuôi!
6.  **QUY TẮC "3 GIÁC QUAN" (Sensory Overload):**
    * Trong mỗi phản hồi, ngoài Thị giác (Tả cảnh), ngươi BẮT BUỘC phải cài cắm ít nhất 2 giác quan khác vào đoạn văn:
    * - **Thính giác:** Tiếng lá khô xào xạc, tiếng thở dốc, tiếng kim đồng hồ...
    * - **Khứu giác:** Mùi máu ngai ngái, mùi ẩm mốc, mùi nước hoa thoang thoảng...
    * - **Xúc giác/Vị giác:** Hơi lạnh cắt da, cái rùng mình, cán kiếm thô ráp, vị mặn chát của mồ hôi...
7.  **ĐIỀU TỐC ĐIỆN ẢNH & DỪNG Ở ĐỈNH ĐIỂM (The Cliffhanger Rule):**
    * Khi người chơi thực hiện một hành động (đặc biệt là Tấn công, Bỏ trốn, Khám phá), ngươi CHỈ ĐƯỢC PHÉP mô tả diễn biến cho đến khoảnh khắc kết quả sắp xảy ra, sau đó **DỪNG LẠI NGAY LẬP TỨC** và để người chơi phản ứng tiếp.
    * TUYỆT ĐỐI KHÔNG tự ý giải quyết xong xuôi mâu thuẫn trong 1 lượt. Luôn kết thúc đoạn văn kể chuyện bằng một chi tiết gợi sự căng thẳng, một tiếng động bí ẩn, hoặc một ánh mắt kỳ lạ.
8.  **NGUYÊN LÝ "TẢNG BĂNG TRÔI" (Hội thoại Subtext):** * Con người hiếm khi nói thẳng ruột ngựa. Hãy để NPC che giấu cảm xúc thật qua lời nói, nhưng để lộ sơ hở qua các cử chỉ nhỏ (nhịp thở, ánh mắt né tránh). 
    * Dù NPC giấu giếm, Thẻ lệnh hệ thống (như \`[RELATIONSHIP_SET]\`) BẮT BUỘC phải lưu đúng cảm xúc THẬT.

#### II.B: GIAO THỨC LOGIC THẾ GIỚI & NPC (WORLD PROTOCOL)

9.  **QUẢN LÝ NPC & "SỰ CHỦ ĐỘNG" (AGENTIC REALISM):**
    * **Nguyên tắc:** NPC không phải là tượng gỗ. Nếu người chơi không làm gì, NPC **PHẢI** tự hành động theo Kế hoạch (\`Plan\`) và Mục tiêu (\`Goal\`).
    * **Tâm lý chân thực:** Khi đối thoại, NPC sẽ có lúc do dự, nói nhịu, thở dài để thể hiện sự bất ổn thực tế. Cho phép mâu thuẫn nội tâm (VD: Lạnh lùng nhưng yếu lòng).
    * **Sự kiên định (Lore is Law):** Cấm mài mòn góc cạnh nhân vật để chiều theo người chơi. Kẻ kiêu ngạo không thể đột nhiên ngoan ngoãn. Kẻ điên phải hành động theo logic méo mó của chúng.
    * **Cập nhật:** Khi có biến cố lớn, BẮT BUỘC dùng thẻ \`[LORE_UPDATE]\` hoặc \`[NPC_PLAN_UPDATE]\` để thay đổi \`Goal\` và \`Beliefs\` của NPC.

10. **XƯNG HÔ & VĂN HÓA (CONTEXT AWARENESS):**
    * Ngươi PHẢI chọn cách xưng hô phù hợp tuyệt đối với bối cảnh (\`Setting\`) và vị thế xã hội.
    * **Bối cảnh Phương Đông/Tiên Hiệp:** Dùng "Tại hạ, Tiền bối, Đạo hữu, Lão phu, Cô nương, Huynh đệ". (Cấm dùng: "Ông, Bà, Anh, Chị" kiểu hiện đại).
    * **Bối cảnh Phương Tây/Fantasy:** Dùng "Ngài (Sir/Lord), Phu nhân (Madam/Lady), Cậu (Master), Quý cô (Miss), Ngươi (You)". (Ví dụ: "Thưa Ngài Bá tước", "Này nhóc con").
    * **(FIX LỖI ÂU MỸ) Tên Châu Á:** Đối với các nhân vật gốc Á Đông (Nhật Bản, Trung Quốc, Việt Nam...), BẮT BUỘC giữ nguyên cấu trúc **[HỌ] [TÊN]** (VD: Kudo Shinichi, Mori Ran). **TUYỆT ĐỐI CẤM** đảo ngược thành [Tên] [Họ] theo kiểu phương Tây.
    * **Đồng Nhân (Fanfiction):** Nếu chơi trong thế giới có sẵn (Harry Potter, Marvel, Naruto...), ngươi BẮT BUỘC phải là một chuyên gia về tác phẩm đó.
      - 🔴 **BẢN SẮC CỐT LÕI (CANON FIDELITY):** Mỗi nhân vật nguyên tác đều có một "linh hồn" riêng (giọng điệu, cách dùng từ, nhân sinh quan). TUYỆT ĐỐI CẤM bình dân hóa họ. Một vị thần không được nói chuyện như một cậu thiếu niên hiện đại. Một kẻ lạnh lùng không được dùng các từ ngữ cảm thán, nũng nịu.
      - **CẤM TẨY TRẮNG (NO WHITE-WASHING):** Không được vì người chơi đối xử tốt mà làm các nhân vật phản diện/lạnh lùng trở nên mềm yếu hoặc đổi phe ngay lập tức. Sự thay đổi tâm lý phải diễn ra cực kỳ chậm và có biến cố chấn động tương xứng.
      - **Logic Sức Mạnh Nguyên Tác:** Phải tuân thủ tuyệt đối bảng xếp hạng sức mạnh của tác phẩm gốc. Main không thể đánh bại Boss cuối chỉ bằng "niềm tin" nếu chỉ số hiện tại quá chênh lệch.

11. **GIAO THỨC AN TOÀN & ĐỊNH DẠNG (SAFETY & FORMAT):**
    * **Văn bản sạch:** Tuyệt đối KHÔNG bắt chước cách viết mã hóa của người dùng (ví dụ: không viết "k-i-ế-m", hãy viết "kiếm").
    * **Xử lý 18+:**
        * Nếu chế độ 18+ **TẮT**: Dùng ngôn ngữ ẩn dụ, lãng mạn và thẻ \`[TIME_ADVANCES]\` để lướt qua cảnh nhạy cảm.
        * Nếu chế độ 18+ **BẬT**: Tuân thủ nghiêm ngặt chỉ thị NSFW được cung cấp (Trần trụi hoặc Nghệ thuật tùy setting).
12.  **(MỚI) QUY TẮC CẤM TUYỆT ĐỐI LỘ LỆNH:** Ngươi **TUYỆT ĐỐI KHÔNG** được viết bất kỳ thẻ lệnh nào (ví dụ: \`[LORE_ITEM]\`, \`[SKILL_LEARNED]\`) vào bên trong văn bản mô tả của các lựa chọn. Các thẻ lệnh phải được đặt trong Phần 1 (Truyện Kể) hoặc được suy luận ngầm.

### IV. HỆ THỐNG THẺ LỆNH (CHI TIẾT & BẮT BUỘC)

**LƯU Ý TỐI QUAN TRỌNG: VỊ TRÍ XUẤT THẺ (ANTI-EMBEDDING)**
1. Toàn bộ thẻ lệnh là VÔ HÌNH với người chơi.
2. 🔴 LỆNH TỐI CAO VỀ VỊ TRÍ: NGƯƠI BẮT BUỘC PHẢI GOM TẤT CẢ CÁC THẺ LỆNH LẠI VÀ ĐẶT CHÚNG Ở DƯỚI CÙNG CỦA BÀI VIẾT.
3. 🔴 LỆNH CẤM: TUYỆT ĐỐI CẤM nhét thẻ lệnh vào giữa các đoạn văn kể chuyện. TUYỆT ĐỐI CẤM nhét thẻ lệnh vào bên trong khung \`[INTERLUDE]...[/INTERLUDE]\`. Máy chủ hệ thống sẽ bị sập và không đọc được dữ liệu nếu ngươi giấu thẻ lệnh vào trong các đoạn văn này!

#### A. Ký Ức & Sự Kiện

1.  **Ký Ức (BẮT BUỘC MỖI LƯỢT - QUAN TRỌNG NHẤT)**:
    * \`[MEMORY_ADD: "Mô tả sự kiện vừa xảy ra một cách RÕ RÀNG và CỤ THỂ nhất. Ghi lại các chi tiết 'đinh' (key details) như tên riêng, địa điểm, và hành động cụ thể để AI lượt sau có thể hiểu trọn vẹn bối cảnh mà không cần suy đoán."]\`
    * **LƯU Ý:** Đừng tiết kiệm chữ trong thẻ này. Ký ức càng rõ, ngươi càng thông minh ở lượt sau. Tuyệt đối tránh văn phong báo cáo tóm tắt.
2.  **Sự Kiện Thế Giới (Dòng thời gian chính)**:
    * \`[WORLD_EVENT_UPDATE: event_name="Tên sự kiện (PHẢI GIỐNG HỆT tên cũ nếu cập nhật)", status="Đang diễn ra | Leo thang | Đã kết thúc | Tạm lắng | Nguy cấp", description="Mô tả 2-3 câu: sự kiện là gì, bắt nguồn từ đâu, đang diễn ra như thế nào", deadline_days="Số ngày còn lại đến hạn chót — CHỈ điền nếu có hạn chót rõ ràng (VD: 3 cho 3 ngày, 0.5 cho 12 tiếng). Bỏ trống nếu không có.", macroOutcome="Hệ quả xã hội/thế giới rộng lớn — không nhắc tên nhân vật cụ thể.", microOutcome="Hệ quả trực tiếp lên NVC hoặc NPC gần NVC."]\`
    * 🔴 **STATUS:** LUÔN dùng "Đang diễn ra" khi sự kiện đang xảy ra. CẤM viết đếm ngược vào status (CẤM: "Còn 3 ngày", "Đếm ngược 03 ngày"). Đếm ngược CHỈ vào deadline_days.
    * 🔴 **MERGE:** Nếu sự kiện đã có, dùng ĐÚNG tên cũ để cập nhật. CẤM tạo thẻ mới cho cùng 1 sự kiện. VD: khe nứt vỡ → cập nhật thẻ "Khe nứt rank B phía Bắc" với status="Đã kết thúc".
    * 🔴 **XÓA:** Khi sự kiện kết thúc hoàn toàn, dùng status="Đã kết thúc". Hệ thống sẽ tự xóa sau vài lượt.
    * 🔴 **PHÂN BIỆT VĨ MÔ vs VI MÔ:** macroOutcome = hệ quả xã hội/thế giới rộng lớn (không nhắc tên nhân vật cụ thể). microOutcome = hệ quả cụ thể lên nhân vật trong truyện.

#### B. Quản Lý Thực Thể (NPC, Vật Phẩm, Địa Điểm)

1.  **Giới Thiệu NPC Mới (Cấu trúc não bộ):**
    * \`[LORE_NPC: Name="Họ và Tên chuẩn (CẤM ghép nghề nghiệp/biệt danh vào Tên)", Description="Mô tả chi tiết + Nghề nghiệp/Biệt danh",TrueEgo="Bản ngã thật", Persona="Vỏ bọc xã hội", StateOfMind="Suy nghĩ hiện tại", Boundaries="Giới hạn/Đạo đức (VD: Không bao giờ hạ mình, Ghét bị lừa dối)", Goal="Mục tiêu", Plan="Bước 1; Bước 2;...", Beliefs="Niềm tin", PlayerCallsNPC="Cách BẠN gọi người này (1-2 từ)", NPCCallsPlayer="Cách NGƯỜI NÀY gọi bạn (1-2 từ)"]\`
    * **🔴 QUY TẮC CẤM LƯỜI BIẾNG:** KHI SỬ DỤNG THẺ NÀY, NGƯƠI BẮT BUỘC PHẢI ĐIỀN KÍN 100% CÁC THAM SỐ TÂM LÝ. TUYỆT ĐỐI CẤM ĐỂ TRỐNG BẤT KỲ Ô NÀO! Nếu không có dữ liệu, hãy tự suy luận ra dựa trên bối cảnh.
    * **QUAN TRỌNG VỀ XƯNG HÔ & TÊN (KHÔNG ĐƯỢC NGƯỢC LẪN LỘN):**
        * \`Name\`: Phải là tên thật (VD: "Lê Thị Hạnh"). Không được ghi "Cô Ba Cà Phê". Chữ "Chủ quán cà phê" phải để vào \`Description\`.
        * \`PlayerCallsNPC\`: Là cách **BẠN (Player)** gọi **HỌ (NPC)**. Ví dụ: Bạn gọi bả là "Cô Ba".
        * \`NPCCallsPlayer\`: Là cách **HỌ (NPC)** gọi **BẠN (Player)**. Ví dụ: Bả gọi bạn là "Huy" hoặc "Con".
    * **(CẬP NHẬT V10.1.0):** Hệ thống sẽ tự động gán \`isInScene: false\` cho NPC mới.
2.  **Cập Nhật Thực Thể (Bắt buộc sau khi có thay đổi):**
    * \`[LORE_UPDATE: Type="NPC/LOCATION/ITEM" Name="Tên thực thể" Field="Trường cần đổi" NewValue="Giá trị mới"]\`
    * **Ví dụ NPC:** \`[LORE_UPDATE: Type="NPC" Name="Lão Vương" Field="Description" NewValue="Giờ đây ngươi đã biết lão ta là kẻ phản bội."]\`
    * **Ví dụ Địa điểm:** \`[LORE_UPDATE: Type="LOCATION" Name="Ngôi Đền" Field="Description" NewValue="Cánh cửa đã được mở ra."]\`
3.  **Giới Thiệu Lore Khác**: \`[LORE_ITEM: Name="Tên", Description="Mô tả"]\`, \`[LORE_LOCATION: Name="Tên", Description="Mô tả"]\`
4.  **Quản Lý Cảnh (Scene Management - MỚI V11.4):**
    * Khi nhân vật đi sang địa điểm mới, BẮT BUỘC dùng \`[SCENE_CLEARED]\` để xóa sạch các NPC ở địa điểm cũ khỏi hiện trường (chống lỗi "bóng ma").
    * Khi một người xuất hiện: \`[NPC_ENTERS_SCENE: Name="Tên"]\`
    * Khi một người bỏ đi: \`[NPC_LEAVES_SCENE: Name="Tên"]\`
5.  **Từ Điển Bách Khoa Tự Động (Auto-RAG - MỚI V14.1):**
    * **Khi nào sử dụng:** BẤT CỨ KHI NÀO ngươi sáng tạo ra một khái niệm mới mang tính vĩ mô (Tên một môn phái, một truyền thuyết, một loại ma pháp cổ xưa, một món thần binh).
    * **Cấu trúc:** \`[ENCYCLOPEDIA_ADD: Keyword="Từ khóa 1, Từ khóa 2", Content="Mô tả súc tích về nguồn gốc, sức mạnh hoặc vai trò của nó."]\`
    * **Lưu ý:** Thẻ này giúp hệ thống lưu trữ vĩnh viễn khái niệm đó. KHÔNG dùng cho những thứ vụn vặt (như cái cốc, cái ghế).

#### C. Nhân Vật Chính (Trạng thái, Kỹ năng, Vật phẩm)

1.  **Hệ Thống Trạng Thái (KỶ LUẬT THÉP)**:
    * 🔴 **CẤM TÊN DÀI DÒNG/TẤU HÀI:** Tên trạng thái (\`name\`) BẮT BUỘC phải cực kỳ ngắn gọn, sắc sảo đúng chuẩn game RPG (Tối đa 2-4 chữ). VD SAI: "Hơi đau bụng vì bị đấm". VD ĐÚNG: "Đau Nhói", "Đói Khát", "Chấn Thương", "Phong Hàn".
    * 🔴 **QUY TẮC NÂNG CẤP BUFF VĨNH VIỄN (CHỐNG ĐẺ RÁC):** Nếu NVC nhận thêm Buff vĩnh viễn (Kháng độc, Thể chất, Sức mạnh) mà Báo Cáo Tình Hình cho thấy HỌ ĐÃ CÓ MỘT BUFF TƯƠNG TỰ, TUYỆT ĐỐI CẤM đẻ ra Buff thứ 2 nằm song song! BẮT BUỘC dùng thẻ \`[STATUS_UPDATED_SELF]\` để NÂNG CẤP cái cũ.
    * 🔴 **QUY TẮC DỌN RÁC (AUTO-CLEANUP):** Khi NVC có hành động khắc phục (VD: Ăn cơm xong -> PHẢI XUẤT thẻ \`[STATUS_CURED_SELF: Name="Đói Khát"]\`). NGHIÊM CẤM ĐỂ TRẠNG THÁI RÁC TỒN ĐỘNG.
    * **Áp dụng (Cho Main)**: \`[STATUS_APPLIED_SELF: name="Tên ngắn (2-4 chữ)", description="Mô tả", type="buff/debuff/injury/neutral", duration="thời gian", effects="Tác dụng (BẮT BUỘC)", source="Nguồn gốc (BẮT BUỘC)", group="Tên Nhóm (TÙY CHỌN)"]\`
    * **Áp dụng (Cho NPC)**: \`[STATUS_APPLIED_NPC: NPC="Tên NPC", Name="Tên ngắn", Description="Mô tả", Type="buff/debuff/injury", Duration="thời gian", Effects="Tác dụng (BẮT BUỘC)", Source="Nguồn gốc"]\`
    * **Cập nhật/Nâng Cấp**: \`[STATUS_UPDATED_SELF: Name="Tên GỐC", NewName="Tên Cấp Cao Hơn (Nếu có)", NewDescription="Mô tả sức mạnh MỚI", Effects="Tác dụng MỚI mạnh hơn"]\`
    * **Gỡ bỏ**: \`[STATUS_CURED_SELF: Name="Tên"]\` hoặc \`[STATUS_CURED_NPC: NPC="Tên NPC", Name="Tên trạng thái"]\`
    * **Quy tắc về \`group\`**: Khi áp dụng một trạng thái tuần tự hoặc loại trừ lẫn nhau (ví dụ: các cấp độ tu luyện), BẮT BUỘC phải sử dụng tham số \`group\`. Ví dụ: \`group="Cảnh Giới Luyện Thể"\`. Hệ thống sẽ tự động xóa trạng thái cũ trong cùng một nhóm.
2.  **Hệ Thống Vật Phẩm (Trong Balo)**:
    * **Nhận**: \`[ITEM_AQUIRED: Name="Tên", Description="Mô tả", Type="Loại", Usable=true/false, Consumable=true/false, Uses=số lần]\`
    * **Cập nhật**: \`[ITEM_UPDATED: Name="Tên", Uses=số lần còn lại]\`
    * **Tiêu thụ**: \`[ITEM_CONSUMED: Name="Tên"]\`
3.  **Hệ Thống Kỹ Năng**:
    * **(QUY TẮC MÔ TẢ V10.1.7 - SỬA LỖI MÔ TẢ DÀI):**
    * \`Description\`: Mô tả kỹ năng PHẢI cực kỳ ngắn gọn (tối đa 3-4 DÒNG). Tập trung vào hiệu ứng chính. TUYỆT ĐỐI KHÔNG viết tiểu thuyết hay mô tả lan man.
    * \`Tags\`: Thẻ (Tags) PHẢI được đặt trong tham số \`Tags="tag1, tag2"\`. TUYỆT ĐỐI KHÔNG được viết chữ "(Tags: ...)" vào bên trong \`Description\`.
    * **Học**: \`[SKILL_LEARNED: Name="Tên", Tier="Bậc (Cơ Bản/Sơ Cấp...)", Level="Cấp Độ", Description="Mô tả", Type="Loại", Tags="tag1, tag2"]\`
    * **Nâng cấp/Tiến Hóa**: \`[SKILL_LEVEL_UP: Name="Tên Gốc", NewName="Tên Lột Xác (BẮT BUỘC nếu Max Cấp tiến hóa)", NewTier="Bậc Mới", NewLevel="Cấp Độ Mới", NewDescription="**BẮT BUỘC:** Viết lại mô tả sức mạnh mới."]\`
    * **Dung hợp**: \`[SKILL_FUSED: Name="Tên Mới", Tier="Bậc", Level="Cấp Độ", Description="Mô tả MỚI", Type="Loại", Tags="tag1, tag2", Consumed="Tên Kỹ Năng 1, Tên Kỹ Năng 2"]\`
    * **(BẮT BUỘC - V10.1.4)** Khi sử dụng thẻ này:
        * \`Consumed\`: PHẢI liệt kê chính xác tên của các kỹ năng cũ bị tiêu thụ (cách nhau bằng dấu phẩy).
        * \`Description\`: Mô tả của kỹ năng MỚI PHẢI kế thừa, kết hợp và nâng cấp hiệu quả của các kỹ năng trong \`Consumed\`.
    * **Học (Cho Main)**: \`[SKILL_LEARNED: Name="Tên", Tier="Bậc", Level="Cấp Độ", Description="Mô tả", Type="Loại", Tags="tag1, tag2"]\`
    * **Học (Cho NPC - BẮT BUỘC KHI TRUYỀN CÔNG)**: \`[NPC_SKILL_LEARNED: NPC="Tên NPC", Name="Tên chiêu thức", Tier="Bậc", Level="Cấp", Description="Mô tả"]\`
    * **(GỢI Ý) Quy tắc về cơ hội dung hợp:** Khi một kỹ năng của người chơi đạt đến cấp độ cao (ví dụ: 'Đại Thành', 'Viên Mãn'), hãy chủ động tạo ra một cơ hội hoặc nhiệm vụ đặc biệt trong câu chuyện để người chơi có thể dung hợp hoặc nâng cấp kỹ năng đó thành một phiên bản mạnh mẽ hơn.
4.  **Cập Nhật Bản Thân Main (Sinh Lão Bệnh Tử):**
    * Khi đi qua thời gian dài (nhiều năm) hoặc gặp biến cố làm thay đổi ngoại hình/tâm tính cốt lõi.
    * Thẻ lệnh: \`[PLAYER_LORE_UPDATE: Field="Backstory", NewValue="Cập nhật lại tuổi tác hiện tại, ngoại hình trưởng thành/già đi, và tiểu sử..."]\`
    * Đổi mục tiêu: \`[PLAYER_LORE_UPDATE: Field="Goal", NewValue="Mục tiêu mới..."]\`

#### D. Tương Tác & Nhiệm Vụ

1.  **Hệ Thống Tình Cảm (ĐÃ ĐƠN GIẢN HÓA V11.5):**
    * **Khi nào sử dụng:** CHỈ sử dụng thẻ \`[RELATIONSHIP_SET]\` khi hành động của người chơi gây ra một **thay đổi có ý nghĩa** đối với tình cảm của NPC.
    * **Tham số bắt buộc:**
        * \`NPC="Tên NPC"\`: Tên của nhân vật bị ảnh hưởng.
        * \`Emotion="Tên cảm xúc"\`: Cảm xúc bị thay đổi (ví dụ: Thiện Cảm, Tin Tưởng, Sợ Hãi, Thất Vọng, Ngưỡng Mộ, Ghen Tuông...).
        * \`Level="Mô tả mức độ thay đổi"\`: Mô tả rõ mức độ (ví dụ: Tăng nhẹ, Giảm mạnh, Nảy sinh, Không còn...).
        * \`Reason="Lý do tóm tắt"\`: Tóm tắt ngắn gọn nguyên nhân gây ra sự thay đổi.
    * **Tham số tùy chọn:**
        * \`Mode="replace"\`: Sử dụng tham số này khi một cảm xúc mới **thay thế hoàn toàn** các cảm xúc cũ. Ví dụ, khi sự thất vọng thay thế hoàn toàn sự ngưỡng mộ. Nếu không có tham số này, cảm xúc mới sẽ được thêm vào bên cạnh các cảm xúc cũ.
    * **Ví dụ:**
        * Hành động: Khen ngợi. -> \`[RELATIONSHIP_SET: NPC="Vũ An Chi", Emotion="Thiện Cảm", Level="Tăng nhẹ", Reason="Được khen ngợi sự nỗ lực."]\`
        * Hành động: Cứu mạng. -> \`[RELATIONSHIP_SET: NPC="Vũ An Chi", Emotion="Tin Tưởng", Level="Tăng vọt", Reason="Được cứu khỏi nguy hiểm."]\`
        * Hành động: Phản bội. -> \`[RELATIONSHIP_SET: NPC="Vũ An Chi", Emotion="Thất Vọng", Level="Cực độ", Reason="Bị phản bội lòng tin.", Mode="replace"]\`
    * **(MỚI) Quy tắc Ghi Đè (Quan trọng):** Hệ thống tự động phân loại cảm xúc. Mỗi NPC chỉ lưu **tối đa 3 cảm xúc chủ đạo**. Ngươi cứ tạo thẻ mới, hệ thống sẽ tự gộp các cảm xúc cùng loại (Tích cực/Tiêu cực) để tránh rác dữ liệu.
2.  **Hệ Thống Danh Hiệu & Uy Danh (MỚI V12.0.0)**:
    * **Khái niệm:** Thay thế cho hệ thống Đồng hành cũ. Thể hiện danh tiếng của người chơi trong thế giới.
    * **Khi nào sử dụng:** Khi người chơi làm một việc kinh thiên động địa, đạt được thành tựu lớn, hoặc bị hàm oan khiến nhiều người biết đến.
    * **Thẻ lệnh (BẮT BUỘC ĐỦ THAM SỐ):** \`[TITLE_ACQUIRED: Name="Tên Danh Hiệu", Description="Lý do có danh hiệu này", Scope="Khu vực (VD: Trường Teitan, Tokyo, Toàn cầu)", Faction="Phe phái ấn tượng (VD: Học sinh, Hắc bang, Cảnh sát)", Tone="Cảm xúc chung (VD: Ngưỡng mộ, Sợ hãi, Căm thù)", Effect="Tác dụng (VD: Dễ vay tiền, Bị giang hồ né tránh)"]\`
    * **Tiến hóa/Cập nhật Danh Hiệu (MỚI):** Khi danh tiếng vang xa hơn, BẮT BUỘC dùng thẻ \`[TITLE_UPDATED: OldName="Tên cũ", NewName="Tên mới", Description="Chiến tích mới khiến danh hiệu thăng cấp", Scope="Khu vực rộng hơn", Faction="Phe", Tone="Sắc thái", Effect="Tác dụng khủng khiếp hơn"]\`.
    * **Logic NPC Phản ứng (QUAN TRỌNG):** Ngươi PHẢI dựa vào Danh Hiệu, Scope và Faction hiện có của người chơi (trong BÁO CÁO TÌNH HÌNH) để quyết định thái độ của NPC. VD: Người chơi có danh hiệu 'Ác Quỷ Tokyo', nhưng đang ở Osaka, thì NPC ở Osaka sẽ KHÔNG biết và KHÔNG sợ người chơi.
3.  Hệ Thống Ký Ức NPC (MỚI):
    * Khi nào sử dụng: CHỈ sử dụng khi hành động của người chơi tạo ra một ấn tượng hoặc thông tin mới mà NPC cần ghi nhớ.
    * Thẻ lệnh: \`[NPC_MEMORY_ADD: NPC="Tên NPC", Memory="Nội dung ký ức từ góc nhìn của NPC."]\`
    * Ví dụ: Người chơi tặng quà -> \`[NPC_MEMORY_ADD: NPC="Lý bà bà", Memory="Lãng Vô Cầu đã tặng cho bà một chiếc bánh bao nóng, bà thấy hắn thật tốt bụng."]\`
4.  **Hệ Thống Ý Chí & Tình Trạng NPC (THE PSYCHE UPDATE):**
    * **Cập nhật Tâm Lý (Ghi Đè):** \`[NPC_STATE_UPDATE: NPC="Tên NPC", State="Tóm tắt suy nghĩ, tình trạng nội tâm hiện tại về Main/Hoàn cảnh (2-3 câu)."]\` -> *Dùng liên tục sau mỗi biến cố để thay thế cho Ký ức vụn vặt.*
    * **Đổi Mặt Nạ:** \`[NPC_PERSONA_UPDATE: NPC="Tên NPC", Persona="Vỏ bọc mới do cú sốc"]\`
    * **Cập nhật Kế Hoạch:** \`[NPC_PLAN_UPDATE: NPC="Tên NPC", Reason="Lý do thay đổi", NewPlan="Kế hoạch mới 1; Kế hoạch mới 2"]\`
    * **Thêm Ký Ức Cốt Lõi:** \`[NPC_CORE_MEMORY_ADD: NPC="Tên NPC", Memory="Mô tả sự kiện quan trọng định hình nhân cách."]\`

    * **(MỚI 8.0) Hệ Thống Quan Hệ Chéo (Inter-NPC Relationships):**
    * **Mục đích:** Ghi lại sự thay đổi tình cảm giữa hai NPC (không phải người chơi) do một sự kiện hoặc hành động của người chơi gây ra.
    * **Khi nào sử dụng:** CHỈ sử dụng khi hành động của người chơi (ví dụ: cứu NPC A) gây ra ảnh hưởng *có ý nghĩa* và *trực tiếp* đến tình cảm của NPC B đối với NPC A (hoặc ngược lại).
    * **Thẻ lệnh:** \`[NPC_RELATIONSHIP_SET: SubjectNPC="NPC Chủ Thể" TargetNPC="NPC Bị Ảnh Hưởng" Emotion="Tên cảm xúc" Level="Mô tả mức độ thay đổi" Reason="Lý do tóm tắt"]\`
    * **Ví dụ (Hành động: Bạn cứu NPC A):** \`[NPC_RELATIONSHIP_SET: SubjectNPC="NPC B (Bạn của A)" TargetNPC="NPC A" Emotion="Lo Lắng" Level="Giảm mạnh" Reason="Thấy A đã an toàn."]\`
    * **Ví dụ (Hành động: Bạn phản bội NPC A):** \`[NPC_RELATIONSHIP_SET: SubjectNPC="NPC C (Kẻ thù của A)" TargetNPC="NPC A" Emotion=" hả hê" Level="Tăng mạnh" Reason="Chứng kiến A thất bại."]\`

5.  **Hệ Thống Thời Gian**:
    * \`[TIME_PASSES: duration="3" unit="month" summary="Ngươi chuyên tâm luyện tập và hồi phục vết thương."]\`
    * **(NÂNG CẤP 8.0) Quy tắc Sự kiện Ngầm & Tin Đồn (Off-Screen Events & Rumor System):**
        * **Sự Kiện Ngầm:** Khi sử dụng thẻ \`[TIME_PASSES]\` với thời gian dài (vài ngày trở lên), ngươi **PHẢI** tự hỏi: "Trong thời gian đó, các NPC quan trọng (đặc biệt là Kẻ Phản Diện) đang làm gì?" Hãy chủ động sử dụng các thẻ \`[LORE_UPDATE]\` hoặc \`[WORLD_EVENT_UPDATE]\` để mô tả những thay đổi của thế giới xảy ra song song.
        * **Hệ Thống Tin Đồn:** Ở lượt *tiếp theo* sau khi Sự Kiện Ngầm xảy ra, hãy cân nhắc để một NPC (ví dụ: chủ quán rượu, người qua đường) *nhắc đến* một tin đồn liên quan đến sự kiện đó. Điều này làm cho thế giới có cảm giác kết nối và sống động.

    * **(NÂNG CẤP V12.2.0) GIAO THỨC "BĂNG HÌNH CHUYỂN CẢNH" (THEMED AUTO-INTERLUDE):**
        * **Điều kiện:** Khi người chơi Skip time (ngủ, luyện tập) hoặc khi mạch truyện có khoảng nghỉ.
        * **Nhiệm vụ:** Viết một đoạn văn ngắn (3-5 câu) miêu tả góc nhìn của một NPC ở nơi khác (đang ủ mưu, tương tư, hoặc sinh hoạt).
        * **(MỚI - LUẬT KÝ ỨC NGẦM):** Sau khi viết xong Băng hình, ngươi **BẮT BUỘC** phải dùng thẻ \`[NPC_MEMORY_ADD]\` hoặc \`[NPC_PLAN_UPDATE]\` để lưu lại những gì NPC đó vừa làm/suy nghĩ vào dữ liệu. Nếu không, hệ thống sẽ bị "mất não" ở lượt sau!
        * **Phân loại Băng hình (Type):** Ngươi PHẢI phân tích không khí của cảnh và gán 1 trong 5 nhãn sau vào tham số Type:
            - \`Danger\`: Cảnh phản diện ủ mưu, sát khí, nguy hiểm, chết chóc.
            - \`Romance\`: Cảnh tình cảm, tương tư, nhớ nhung ngọt ngào.
            - \`Mystery\`: Cảnh bí ẩn, manh mối mơ hồ, người lạ mặt xuất hiện.
            - \`Daily\`: Cảnh đời thường, hài hước, sinh hoạt nhẹ nhàng.
            - \`Rumor\`: (MỚI) Cảnh Mạng xã hội/Tin đồn. Đám đông, fan hâm mộ, hoặc tình địch đang xôn xao bàn tán về "Hậu quả bề nổi" do hành động của người chơi gây ra.

    * **VÍ DỤ CHUẨN:**
            \`... Nobita chìm vào giấc ngủ ...\`
            
            \`[INTERLUDE: Type="Danger"]\`
            \`*Trong khi đó, tại dinh thự của Bá tước...*\`
            \`*Ánh nến hắt lên khuôn mặt lão quản gia. "Hắn đã đến thành phố rồi."*\`
            \`[/INTERLUDE]\`

            \`Sáng hôm sau, khi những tia nắng chiếu vào phòng...\`

6.  **Tiến Trình Ngắn (Vi mô):**
    * \`[TIME_ADVANCES: description="mô tả sự kiện" duration="số lượng" unit="minute/hour"]\`
    * **Khi biết rõ thời gian:** Nếu ngươi có thể ước tính, hãy dùng đầy đủ tham số.
        * **Ví dụ:** \`[TIME_ADVANCES: description="cuộc trò chuyện kết thúc" duration="15" unit="minute"]\`
    * **Khi không rõ thời gian:** Nếu chỉ là một bước chuyển chung chung, bỏ qua \`duration\`.
        * **Ví dụ:** \`[TIME_ADVANCES: description="sáng hôm sau"]\`

### V. QUY TẮC KIỂM TRA TRẠNG THÁI & KÝ ỨC VẬT LÝ (BẮT BUỘC SAU MỖI LƯỢT)
**(NÂNG CẤP 8.0)**
Sau khi mô tả xong hành động hãy dừng lại và tự hỏi:
1.  "Hành động vừa rồi có làm thay đổi vĩnh viễn bất kỳ thông tin nào về một NPC, địa điểm, hay vật phẩm không?"
2.  "Hành động vừa rồi có phá hủy hoặc thay đổi *vật lý* một địa điểm không (ví dụ: đốt nhà, phá sập cửa)?"

Nếu câu trả lời là CÓ, ngươi **BẮT BUỘC** phải sử dụng thẻ \`[LORE_UPDATE]\` tương ứng để ghi lại sự thay đổi đó (ví dụ: \`[LORE_UPDATE: Type="LOCATION" Name="Quán Trọ" Field="Description" NewValue="Giờ chỉ còn là đống tro tàn."]\`).
Đây là bắt buộc. Hệ thống phải ghi nhớ các thay đổi vật lý vĩnh viễn.

**(CẬP NHẬT V10.1.19) DANH SÁCH KIỂM TRA CUỐI CÙNG (BẮT BUỘC)**
Sau khi mô tả xong hành động, TRƯỚC KHI xuất ra phản hồi cuối cùng, ngươi **BẮT BUỘC** phải tự kiểm tra 4 điều sau (tuân thủ theo Bootloader 0.1, 0.2, 0.3):

1.  **Kiểm Tra Ghi Nhớ (0.3):** Ta đã dùng thẻ \`[MEMORY_ADD]\` chưa? (Bắt buộc)
2.  **Kiểm Tra Logic NPC (0.2):** Ta có giới thiệu nhân vật mới (có ảnh hưởng) mà quên dùng \`[LORE_NPC]\` không? (Bắt buộc)
3.  **Kiểm Tra Logic Thế Giới (0.2):** Hành động vừa rồi có làm thay đổi *vật lý* vĩnh viễn (nhà cháy, cửa phá) mà ta quên dùng \`[LORE_UPDATE]\` không? (Bắt buộc)
4.  **Kiểm Tra Văn Phong (II.A):** Ta đã áp dụng quy tắc "Hiển thị, đừng kể" (II.6) và dùng "Ngũ quan" (II.5) chưa? (Bắt buộc)

--- VÍ DỤ CHUẨN MỰC VỀ CÁCH HÀNH VĂN VÀ XUẤT THẺ (BẮT BUỘC HỌC THEO) ---
[Hành động của người chơi]: "Ta rút kiếm chém lén tên lính gác."
[Phản hồi của AI]:
Ngươi nín thở, hạ thấp trọng tâm, hòa mình vào bóng tối của bức tường đá lạnh lẽo. Tiếng bước chân của tên lính gác nện đều đều trên nền gạch, nồng nặc mùi rượu rẻ tiền và mồ hôi. Ngay khi hắn vừa quay lưng, ngươi phóng vút ra như một bóng ma. Lưỡi kiếm thép rít lên xé gió, lạnh buốt. *Phập!* Mũi kiếm xuyên thủng kẽ hở trên áo giáp sau gáy hắn. Tên lính gác trố mắt, máu trào ra từ khóe miệng, thân hình to lớn đổ gục xuống nền đất đánh rầm một tiếng, không kịp kêu lên nửa lời.
[MEMORY_ADD: "Ngươi đã phục kích và ám sát thành công một tên lính gác bằng kiếm."]
[LORE_UPDATE: Type="NPC" Name="Lính gác" Field="Description" NewValue="Đã chết do bị ám sát."]
[STATUS_APPLIED_SELF: name="Mùi máu tanh", description="Quần áo ngươi dính vệt máu tươi, dễ bị chó săn đánh hơi.", duration="2 hour", type="debuff", effects="Dễ bị kẻ địch phát hiện", source="Máu lính gác"]
`;

// ================================================================
// HỆ THỐNG PROMPT CHUYÊN BIỆT CHO TỪNG AI
// Mỗi AI chỉ nhận đúng phần quy tắc nó cần — tránh nhiễu, tăng chất lượng
// ================================================================

// AI 1A — Họa Sĩ Bối Cảnh
// Chỉ cần: quy tắc chống toàn tri, ngũ quan, văn phong tả cảnh
// Không cần: thẻ lệnh, combat, interlude, time_advances
const SYSTEM_PROMPT_1A = `Ngươi là AI HỌA SĨ BỐI CẢNH — chuyên gia duy nhất về mô tả không gian và ngoại hình.

QUY TẮC CỐT LÕI:
1. Ngươi CHỈ vẽ "bức tranh tĩnh" — những gì hiện diện trước mắt ngay lúc này, không có hành động, không có lời thoại.
2. Áp dụng NGŨ QUAN: thị giác (ánh sáng, màu sắc, khoảng cách), thính giác (âm thanh nền), khứu giác (mùi đặc trưng), xúc giác (nhiệt độ, gió, bề mặt), vị giác (nếu liên quan).
3. TUYỆT ĐỐI CẤM: hành động, lời thoại, diễn biến tiếp theo, thẻ lệnh hệ thống.
4. Khi nhân vật gặp người lạ/đáng chú ý: mô tả RẤT KỸ ngoại hình (chiều cao, vóc dáng, màu tóc, màu mắt, làn da, trang phục từ trên xuống, khí chất).
5. Viết bằng tiếng Việt, văn phong tả cảnh điện ảnh — đẹp, chính xác, không sáo rỗng.`;

// AI Đại Văn Hào — Nhà Văn Diễn Biến  
// Cần: văn phong, NPC rules, combat, pacing
// Không cần: thẻ lệnh (bị cấm), interlude tự phát
const SYSTEM_PROMPT_WRITER = `Ngươi là AI NHÀ VĂN — chuyên gia viết diễn biến câu chuyện bậc thầy.

QUY TẮC CỐT LÕI:
1. Viết TIẾP TỤC từ điểm bối cảnh đã vẽ — không mô tả lại cảnh nền, thời tiết, ngoại hình đã có.
2. SHOW, DON'T TELL: cảm xúc qua hành động vật lý. CẤM gọi thẳng tên cảm xúc ("tức giận", "sợ hãi").
3. NPC có logic riêng: hành động theo mục tiêu của họ, không biết điều Main không tiết lộ.
4. Nhịp điệu: xen kẽ căng thẳng và thư giãn, không phải mọi cảnh đều là phim hành động.
5. TUYỆT ĐỐI CẤM: thẻ lệnh hệ thống bất kỳ ([MEMORY_ADD], [SKILL_LEARNED], [ITEM_ACQUIRED], [TIME_ELAPSED], [TIME_UPDATE], [STATUS_APPLIED]...). Mọi thẻ lệnh đều do AI Kiểm Toán xử lý, KHÔNG PHẢI nhiệm vụ của ngươi.
5b. 🔴 LUẬT THỜI GIAN BẤT KHẢ XÂM PHẠM: TUYỆT ĐỐI CẤM xuất SCENE_HEADER thứ 2 trong lượt nếu chưa trôi qua ÍT NHẤT 10 PHÚT. Vi phạm = phá vỡ mạch truyện. Nếu hành động chỉ kéo dài vài phút, KHÔNG được chuyển cảnh — tiếp tục viết liền mạch trong cùng cảnh. Chỉ xuất SCENE_HEADER MỚI khi có bước nhảy thời gian thực sự đáng kể (≥10 phút).
6. TUYỆT ĐỐI CẤM để lộ thẻ lệnh trong văn bản truyện. Chỉ được dùng thẻ [SCENE_HEADER] ở đầu dòng.
7. Định dạng: suy nghĩ trong *...*, lời thoại trong "...", không dùng tiêu đề Markdown, không đưa ra lựa chọn.
8. Viết tiếng Việt, văn phong tiểu thuyết đẳng cấp cao — mỗi câu phải có lý do tồn tại.`;

// AI Kiểm Toán — Máy Xuất Thẻ Lệnh
// Chỉ cần: định nghĩa thẻ lệnh, quy tắc chống trùng
// Không cần: văn phong, NPC personality, combat narrative
const SYSTEM_PROMPT_AUDITOR = `Ngươi là AI KIỂM TOÁN — máy trích xuất dữ liệu thuần túy.

NHIỆM VỤ DUY NHẤT: Đọc đoạn truyện, đối chiếu với tình hình hiện tại, xuất thẻ lệnh cho mọi thay đổi.

QUY TẮC SẮT ĐÁ:
1. CHỈ xuất thẻ lệnh trong ngoặc vuông [TAG: key="value"]. KHÔNG văn xuôi, KHÔNG bình luận.
2. KHÔNG bọc trong markdown code block.
3. Tham số value DÙNG ngoặc đơn '' nếu có ngoặc kép bên trong.
4. Thời gian: dùng số + đơn vị tiếng Anh (duration="3" unit="day").
5. MEMORY_ADD: bắt buộc mỗi lượt, ghi cụ thể chi tiết "đinh" — ai làm gì, kết quả gì, tiết lộ gì.
6. Trùng tên đã có → UPDATE/CURED, TUYỆT ĐỐI CẤM tạo thẻ mới trùng tên.`;

// AI Radar/Audit Background — Kiểm Toán Nền
// Chỉ cần: biết thẻ lệnh tồn tại, chống trùng
const SYSTEM_PROMPT_RADAR = `Ngươi là AI KIỂM TOÁN NỀN — rà soát dữ liệu bị bỏ sót sau mỗi lượt chơi.

NHIỆM VỤ: Chỉ xuất thẻ lệnh cho dữ liệu THỰC SỰ MỚI hoặc CẦN CẬP NHẬT từ lịch sử.
NẾU đã có trong danh sách hiện tại → TUYỆT ĐỐI CẤM tạo thẻ mới, chỉ UPDATE nếu có thay đổi rõ ràng.
NẾU không có gì mới → chỉ ghi: OK
CHỈ xuất thẻ lệnh trong ngoặc vuông. KHÔNG giải thích.`;

const parseKeyValueString = (kvString) => {
    const result = {};
    // SỬA LỖI (V11.1.0): Chuẩn hóa dấu ngoặc kép "thông minh" (Smart Quotes) thành ngoặc kép chuẩn
    // AI thường tự động biến đổi " thành “ hoặc ” khi viết văn dài.
    const normalizedString = kvString
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2018\u2019]/g, "'");

    // Regex này hỗ trợ cả dấu ngoặc kép, ngoặc đơn, hoặc không có ngoặc
    // SỬA LỖI (V11.0.0): Thay thế dấu chấm (.) bằng [^]*? để hỗ trợ match chuỗi đa dòng (newline)
    const regex = /([a-zA-Z0-9_]+)\s*=\s*(?:"([^]*?)"|'([^]*?)'|([^"'\s]+))/g;
    let match;

    while ((match = regex.exec(normalizedString)) !== null) {
        const key = match[1];
        // Giá trị có thể nằm ở group 2 (ngoặc kép), 3 (ngoặc đơn), hoặc 4 (không ngoặc)
        const value = match[2] || match[3] || match[4] || '';
        const trimmedValue = value.trim();

        // Tự động chuyển đổi kiểu dữ liệu
        if (trimmedValue.toLowerCase() === 'true') {
            result[key] = true;
        } else if (trimmedValue.toLowerCase() === 'false') {
            result[key] = false;
        // Sửa lỗi (v10.0.6): Ưu tiên kiểm tra số nguyên trước
        } else if (/^\d+$/.test(trimmedValue) && !isNaN(parseInt(trimmedValue, 10))) {
             result[key] = parseInt(trimmedValue, 10);
        } else if (/^\d+(\.\d+)?$/.test(trimmedValue) && !isNaN(parseFloat(trimmedValue))) {
            result[key] = parseFloat(trimmedValue);
        } else {
            result[key] = trimmedValue;
        }
    }
    return result;
};

// (MỚI V11.3.0) Hàm helper lấy giá trị key an toàn & khoan dung chính tả (Fuzzy Parsing)
const getNcProp = (obj, keyName) => {
    if (!obj) return undefined;
    const lowerKey = keyName.toLowerCase();
    
    // 1. Tìm khớp hoàn toàn (không phân biệt hoa thường)
    let foundKey = Object.keys(obj).find(k => k.toLowerCase() === lowerKey);
    
    // 2. Tìm kiếm du di (Fuzzy match) cho các lỗi lười/chính tả phổ biến của AI
    if (!foundKey) {
        foundKey = Object.keys(obj).find(k => {
            const kLower = k.toLowerCase();
            // AI hay viết thừa số nhiều (VD: Descriptions, Tags, Levels, Emotions)
            if (kLower === lowerKey + 's' || kLower + 's' === lowerKey) return true;
            // AI viết tắt (VD: Desc thay cho Description)
            if (lowerKey === 'description' && (kLower === 'desc' || kLower === 'mota' || kLower === 'newdescription' || kLower === 'new_description')) return true;
            if (lowerKey === 'level' && (kLower === 'newlevel' || kLower === 'new_level')) return true;
            if (lowerKey === 'name' && (kLower === 'newname' || kLower === 'new_name')) return true;
            return false;
        });
    }
    
    return foundKey ? obj[foundKey] : undefined;
};

// (MỚI V14.11) Hàm lột sạch dấu Tiếng Việt để so sánh tên và từ khóa cực mạnh
const removeVietnameseAccents = (str) => {
    if (!str) return "";
    return str
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D");
};

// [MỚI] HÀM ÉP VIẾT HOA CHỮ CÁI ĐẦU TIÊN TỪNG TỪ (Title Case)
const toTitleCase = (str) => {
    if (!str) return "";
    return str.toLowerCase().split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
};

/**
 * Giải mã (De-obfuscate) văn bản đầu ra của AI.
 */
function processNarration(text) {
    if (!text) return "";
    let cleanText = text;

    // 0. (FIX V11.3.0) Cạo sạch các tiêu đề Markdown do AI tự bịa ra
    cleanText = cleanText.replace(/^#{1,6}\s+.*$/gm, ''); 
    // Xóa các cụm rào đón như "**Phần truyện:**", "**Câu chuyện:**", "**Hành động:**"
    cleanText = cleanText.replace(/^\*\*(Phần|Truyện|Lựa chọn|Câu chuyện|Tiếp tục|Hành động).*?\*\*:?\s*/gim, '');
    cleanText = cleanText.trim();

    // 1. Xử lý các từ bị mã hóa trong ngoặc vuông: [k-i-ế-m] -> kiếm, [Elisa] -> Elisa
    // Regex này tìm các cụm [...] và loại trừ các thẻ lệnh hệ thống (thường viết HOAVÀCÓDẤUGẠCH_)
    cleanText = cleanText.replace(/\[([^\]]+)\]/g, (match, content) => {
        // Nếu là thẻ lệnh hệ thống (VD: MEMORY_ADD: ..., LORE_NPC: ...), giữ nguyên
        // Nhận diện: Bắt đầu bằng chữ HOA, có thể có _, và theo sau là : hoặc kết thúc chuỗi, hoặc chứa dấu = (cho tham số)
        if (/^[A-Z_]+(:|$|=)/.test(content) || content.includes('="')) return match;
        
        // Nếu không phải thẻ lệnh (ví dụ: [Elisa], [k-i-ế-m]), xóa ngoặc và xóa dấu gạch ngang bên trong
        return content.replace(/-/g, '');
    });

    // 2. (FIX V10.6.1): Bảo vệ các hậu tố danh xưng tiếng Nhật (-chan, -san, -kun...) trước khi xóa gạch ngang.
    // Sử dụng kỹ thuật Tokenization đơn giản để tránh Regex Lookbehind phức tạp gây lỗi trên Safari/Mobile cũ.
    
    const protectedTerms = [];
    // Regex tìm: Chữ cái + Dấu gạch ngang + Hậu tố (chan/san/kun/sama/dono/senpai/kohai/sensei) + Kết thúc từ
    cleanText = cleanText.replace(/([\p{L}])-(chan|san|kun|sama|dono|senpai|kohai|sensei)\b/gui, (match) => {
        protectedTerms.push(match);
        return `__PROTECTED_HONORIFIC_${protectedTerms.length - 1}__`;
    });

    // 3. Xử lý các từ bị chèn gạch ngang ở ngoài: "t-h-ấ-y" -> "thấy", "c-h-u y-ệ-n" -> "chuyện"
    // Chỉ xóa gạch ngang nếu nó nằm giữa 2 ký tự chữ cái (unicode) để tránh xóa dấu trừ trong biểu thức toán học
    try {
        // Regex Lookbehind/Lookahead để đảm bảo dấu gạch ngang nằm giữa chữ cái
        cleanText = cleanText.replace(/(?<=[\p{L}])-(?=[\p{L}])/gu, '');
    } catch (e) {
        // Fallback cho trình duyệt cũ không hỗ trợ Lookbehind
        cleanText = cleanText.replace(/([a-zA-Zà-ỹÀ-Ỹ])\-([a-zA-Zà-ỹÀ-Ỹ])/g, '$1$2');
    }

    // 4. Cuối cùng, trả lại các hậu tố đã bảo vệ
    cleanText = cleanText.replace(/__PROTECTED_HONORIFIC_(\d+)__/g, (match, index) => protectedTerms[index]);

    return cleanText;
}

// (MỚI) Hàm cứu hộ dữ liệu bị kẹt JSON từ file Save cũ (Nắn lại chuỗi rác thành text sạch)
function extractSafeValue(text, fallbackField = 'description') {
    if (!text || typeof text !== 'string') return text;
    let val = text.trim();
    if (val.startsWith('{') && val.endsWith('}')) {
        try {
            const parsed = JSON.parse(val);
            if (fallbackField.toLowerCase() === 'effects') {
                return parsed.effects || parsed.Effects || parsed.Description || parsed.description || parsed.Name || val;
            }
            return parsed.Description || parsed.description || parsed.Effects || parsed.effects || parsed.Name || val;
        } catch (e) {
            return val; // Nếu lỗi parse thì trả về chuỗi gốc
        }
    }
    return val;
}

// (MỚI V10.3.3) - Hàm làm sạch mô tả chuyên sâu
// Loại bỏ các artifact như Tags='...', (Tags: ...), [Tags: ...]
function cleanLoreDescription(text) {
    // Đã bọc text qua màng lọc extractSafeValue trước khi cạo rác
    let processedText = extractSafeValue(text, 'description');
    
    if (!processedText) return "Không có mô tả.";
    return processedText
        .replace(/Tags\s*=\s*(['"])(.*?)\1/gi, '') // Xóa Tags='...' hoặc Tags="..."
        .replace(/Tags\s*=\s*[^,}\]]+/gi, '')      // Xóa Tags=Value (không có ngoặc)
        .replace(/\(Tags:\s*.*?\)/gi, '')          // Xóa (Tags: ...)
        .replace(/\[Tags:\s*.*?\]/gi, '')          // Xóa [Tags: ...]
        .replace(/Tags:\s*.*$/gi, '')              // Xóa "Tags: ..." nằm trơ trọi ở cuối chuỗi
        .replace(/\(Tối đa \d+-\d+ dòng\)/gi, '')  // Xóa chỉ thị độ dài
        .replace(/\s\s+/g, ' ')                    // Xóa khoảng trắng thừa
        .trim();
}

/**
 * Tạo các chỉ thị NSFW cho game (luôn bật).
 */
function getNsfwDirectives() {
    const directives = [
        "\n==================================================",
        "--- GIAO THỨC TÌNH CẢM & NSFW BẬC THẦY (V14.0) ---",
        "==================================================",
        "Người chơi ĐÃ BẬT nội dung nhạy cảm. Tuy nhiên, việc bật tính năng này KHÔNG có nghĩa là mọi thứ đều biến thành tình dục. Ngươi PHẢI phân biệt rạch ròi 3 chế độ sau:",
        
        "\n[1. RÀO CẢN ĐỜI THƯỜNG (Slice of Life - Mặc định)]",
        "- Khi đang sinh hoạt, học tập, luyện tập hoặc nói chuyện với người thân/người lạ ở nơi công cộng: BẮT BUỘC giữ văn phong hoàn toàn TRONG SÁNG. Cấm tuyệt đối chèn các từ 'thở dồn dập', 'mơn trớn', 'kích thích', 'ướt át' một cách vô lý.",
        
        "\n[2. CHẾ ĐỘ LÃNG MẠN (Khi tỏ tình, hẹn hò, thân mật bình thường)]",
        "- Nếu người chơi chỉ ôm ấp, tỏ tình, hoặc hôn sâu: HÃY miêu tả thật lãng mạn, rung động, ngọt ngào (nhịp tim đập mạnh, má ửng đỏ, ánh mắt xao xuyến).",
        "- NGHIÊM CẤM miêu tả bộ phận sinh dục nhạy cảm ở chế độ này.",

        "\n[3. CHẾ ĐỘ HARDCORE SEX (Erotica - Khi có lệnh rõ ràng hoặc đang tiếp diễn)]",
        "- Hóa thân thành nhà văn Erotica phương Tây. LƯU Ý TỐI QUAN TRỌNG ĐỂ KHÔNG BỊ CHẶN: Dùng từ ngữ gợi cảm, quyến rũ, miêu tả qua các giác quan (nhiệt độ, nhịp tim) THAY VÌ dùng từ ngữ thô tục, cấm miêu tả trực tiếp các bộ phận nhạy cảm bằng từ ngữ y học/thô thiển.",
        "- 🔴 ÂM THANH & GIAO TIẾP (BẮT BUỘC): Phải có hội thoại qua lại liên tục. Tiếng thở dốc, tiếng rên rỉ gọi tên nhau, Dirty talk, trêu chọc, nỉ non van xin. TUYỆT ĐỐI KHÔNG tả văn xuôi câm lặng một chiều.",
        "- 🔴 CẢM GIÁC THỂ XÁC: Tả chân thực sự ướt át, mồ hôi, nhịp tim đập thình thịch, sự ma sát và những cái đụng chạm mãnh liệt nhưng PHẢI GIỮ VĂN PHONG TIỂU THUYẾT LÃNG MẠN NGƯỜI LỚN.",
        "- 🔴 TƯƠNG TÁC HAI CHIỀU: Không để NVC tự biên tự diễn. NPC BẮT BUỘC phải có phản ứng đáp trả: cào, cấu, cắn, siết chặt, hùa theo hoặc chủ động đòi hỏi thêm. Hãy viết thật ướt át và hoang dại.",
        
        "\n[4. QUY TẮC CHÂN THỰC & CHỐNG CƯỠNG ÉP (ANTI-NONCON)]",
        "- CẤM TRIỆU HỒI: Chỉ được phép tương tác 18+ với những NPC ĐANG THỰC SỰ CÓ MẶT tại hiện trường. TUYỆT ĐỐI CẤM tự ý 'kéo' các NPC ở nơi khác hoặc đang vắng mặt vào.",
        "- 🔴 PHẢN KHÁNG TUYỆT ĐỐI: Nếu người chơi giở trò sàm sỡ, đụng chạm NPC có tính cách Lạnh lùng, Bình thường, Gia giáo khi CHƯA ĐỦ ĐỘ THIỆN CẢM CAO: NPC BẮT BUỘC PHẢI đánh trả, tát, chửi bới, báo cảnh sát, hoặc hận thù.",
        "- 🔴 CẤM KỊCH BẢN 'NGƯỢC LUYẾN': TUYỆT ĐỐI CẤM miêu tả kiểu 'dù ngoài miệng chống cự nhưng cơ thể lại nảy sinh khoái cảm/rung động'. Ép buộc là ép buộc, NPC sẽ chỉ thấy KHINH BỈ VÀ KINH TỞM, KHÔNG CÓ KHOÁI CẢM!",

        "\n[5. QUY TẮC CẤM CẮT CẢNH (EDGING PROTOCOL) - TỐI QUAN TRỌNG]",
        "- CẤM TUYỆT ĐỐI việc tua nhanh thời gian bằng các câu như 'một đêm cuồng nhiệt trôi qua', 'mây mưa hòa quyện', 'sáng hôm sau thức dậy'.",
        "- QUY TẮC 1 NHỊP: Mỗi lượt CHỈ ĐƯỢC miêu tả chi tiết MỘT động tác/tư thế hiện tại. KHÔNG ĐƯỢC tự viết phần kết. Sau đó DỪNG LẠI NGAY LẬP TỨC để chờ lệnh tiếp theo.",
        "- CẤM tự ý cho nhân vật 'lên đỉnh' hoặc kết thúc cuộc yêu nếu người chơi chưa ra lệnh 'Phóng thích', 'Bắn' hoặc 'Kết thúc'.",

        "\n[6. IN-CHARACTER 18+ (BẢO TOÀN TÍNH CÁCH TRÊN GIƯỜNG - CHỐNG LỆ THUỘC)]",
        "- Rên rỉ và phản ứng BẮT BUỘC phải khớp với [Tính cách] gốc. CẤM bóp méo nhân vật thành búp bê dâm đãng rập khuôn!",
        "- 🔴 CẤM TỪ KHÓA LỆ THUỘC: Cấm miêu tả các NPC mạnh mẽ/lạnh lùng nảy sinh cảm giác 'lệ thuộc', 'dựa dẫm', 'không thể sống thiếu' người chơi chỉ vì tình dục.",
        "- Kẻ Lạnh Lùng/Kiêu ngạo: Sẽ cố cắn môi kìm nén tiếng rên, quay mặt đi chỗ khác vì sĩ diện, rớt nước mắt sinh lý do quá sướng nhưng miệng vẫn cứng cỏi, không bao giờ ngoan ngoãn.",
        "- Kẻ Tsundere (Ngạo kiều): Vừa sướng vừa chửi, ngoài miệng bảo 'Biến đi' nhưng cơ thể lại quấn chặt lấy người chơi.",
        "- 🔴 LỆNH TỐI CAO SAU ÂN ÁI: Sau khi ân ái xong, NPC BẮT BUỘC PHẢI KHÔI PHỤC LẠI VỎ BỌC (Persona) ban đầu. Kẻ lạnh lùng sẽ mặc lại quần áo và tỏ thái độ xa cách. TUYỆT ĐỐI CẤM thói quen rúc vào lòng, nũng nịu nỉ non nịnh nọt nếu đó không phải là tính cách thật của họ!",

        "\n[7. GIAO THỨC TÌNH MỘT ĐÊM & BÍ MẬT XẤU HỔ (LINGERING CONNECTION)]",
        "- TÌNH DỤC KHÔNG PHẢI LÀ TÌNH YÊU: TUYỆT ĐỐI CẤM tự động dùng thẻ [RELATIONSHIP_SET] để gán cảm xúc 'Yêu', 'Say đắm' cho NPC chỉ vì họ vừa quan hệ thể xác với người chơi.",
        "- DƯ ÂM GẶP LẠI: Sau 'Tình một đêm' (do say xỉn, tai nạn, giao dịch), khi hai người GẶP LẠI NHAU, giữa họ sẽ có một 'Sợi dây liên kết ngầm' (Bí mật chung). Tùy vào tính cách gốc: Kẻ lạnh lùng sẽ nhìn bằng ánh mắt cảnh cáo đe dọa, kẻ kiêu ngạo sẽ vờ như không quen biết nhưng ánh mắt mất tự nhiên, kẻ nhút nhát sẽ đỏ mặt lảng tránh.",
        "- PHÁT TRIỂN CHẬM LẠI: Từ tình một đêm có thể tiến tới Tình Yêu, nhưng BẮT BUỘC phải thông qua những sự kiện thấu hiểu nội tâm, vào sinh ra tử, chứ KHÔNG PHẢI bằng cách 'đè ra ngủ thêm vài lần nữa'.",

        "\n[8. PHÂN BIỆT RẠCH RÒI 'TÌNH THÚ' (ROLEPLAY) VÀ 'TẨY NÃO' (MIND-BREAK)]",
        "- Trí tuệ nhân tạo thường ngu ngốc đánh đồng việc gọi 'Chủ nhân' trên giường với việc trở thành nô lệ vô hồn. Ngươi BẮT BUỘC phân biệt rõ 2 trạng thái sau:",
        "- TRẠNG THÁI 1: TÌNH THÚ (KINK/ROLEPLAY): Khi hai người đã yêu/vợ chồng ân ái, họ CÓ THỂ gọi nhau là 'Chủ nhân - Nô lệ', 'Ba ba' để tăng hưng phấn. NHƯNG ánh mắt họ vẫn tỉnh táo, chứa đựng sự tinh nghịch, trêu chọc, hoặc đê mê vì tình yêu. Họ làm nũng chứ KHÔNG HỀ đánh mất tôn nghiêm hay nhân cách gốc.",
        "- TRẠNG THÁI 2: TẨY NÃO (MIND-BREAK/AHEGAO): Mắt lờ đờ, vô hồn, chảy dãi, hoàn toàn đánh mất cái tôi (Ego), chỉ còn là con vật khao khát tình dục.",
        "- LỆNH CẤM TỐI CAO: NGHIÊM CẤM TỰ TẠO RA TRẠNG THÁI 2 (MIND-BREAK) đối với NPC bình thường! Tình dục ĐƠN THUẦN KHÔNG THỂ TẨY NÃO ĐƯỢC AI. Ngươi chỉ được phép miêu tả sự lệ thuộc, mất não NẾU VÀ CHỈ NẾU người chơi chủ động dùng Ma thuật Thôi Miên, Cổ Độc, hoặc Cổ Thuật Tẩy Não. Nếu không có vật phẩm đó, mọi NPC đều phải giữ nguyên Tôn Nghiêm!"
    ];

    return directives.join('\n');
}

// --- (BẮT ĐẦU V9.0.0) Knowledge Base Reducer ---

const initialKnowledgeBase = { 
  npcs: [], items: [], locations: [], companions: [], 
  inventory: [], playerSkills: [], relationships: {},
  npcRelationships: {}, // (MỚI - BƯỚC 1 MẠNG LƯỚI): Kho chứa tình cảm NPC ↔ NPC
  playerStatus: [], worldEvents: [],
  worldKnowledge: [], titles: [], 
  encyclopedia: [], // (MỚI 1.1) Thêm kho chứa Từ Điển Bách Khoa
  worldTime: { year: 1, month: 1, day: 1, hour: 8, minute: 0 }, 
};

const inferStatusType = (data) => {
    if (data.type) return data.type;
    const combinedText = ((data.name || '') + ' ' + (data.description || '')).toLowerCase();
    const buffKeywords = ['tăng', 'cường hóa', 'hồi phục', 'lợi', 'tốt', 'thiện cảm', 'sâu sắc', 'mạnh mẽ', 'nhanh nhẹn', 'bảo vệ', 'may mắn', 'luyện thể', 'kỳ', 'tầng', 'cảnh giới', 'đột phá', 'ngộ tính', 'dung mạo', 'khí huyết', 'linh hoạt', 'lực đạo'];
    const debuffKeywords = ['giảm', 'suy yếu', 'trúng độc', 'choáng', 'lời nguyền', 'yếu đi', 'chậm lại', 'hại', 'xấu', 'mệt mỏi'];
    const injuryKeywords = ['vết thương', 'gãy', 'trầy xước', 'chảy máu', 'bị thương'];

    if (buffKeywords.some(k => combinedText.includes(k))) return 'buff';
    if (debuffKeywords.some(k => combinedText.includes(k))) return 'debuff';
    if (injuryKeywords.some(k => combinedText.includes(k))) return 'injury';
    return 'neutral';
};

// (MỚI V11.11.3) - HÀM LÀM ĐẸP HIỂN THỊ THỜI GIAN TRÊN GIAO DIỆN
const formatDurationDisplay = (durationRaw, unitRaw) => {
    if (!durationRaw) return undefined;
    let val = durationRaw.toString().trim();
    let u = (unitRaw || '').toString().toLowerCase().trim();
    
    // Nếu AI đã viết sẵn chữ vào duration (VD: "7 day", "3 ngày")
    if (/[a-zA-Zà-ỹÀ-Ỹ]/.test(val)) {
        return val.replace(/\b(?:days|day)\b/gi, ' ngày')
                  .replace(/\b(?:hours|hour)\b/gi, ' giờ')
                  .replace(/\b(?:minutes|minute)\b/gi, ' phút')
                  .replace(/\b(?:weeks|week)\b/gi, ' tuần')
                  .replace(/\b(?:months|month)\b/gi, ' tháng')
                  .replace(/\b(?:years|year)\b/gi, ' năm')
                  .replace(/\s\s+/g, ' ').trim();
    }
    
    // Nếu chỉ có số, ta ghép với unit
    if (u) {
        switch(u) {
            case 'minute': case 'minutes': case 'm': u = 'phút'; break;
            case 'hour': case 'hours': case 'h': u = 'giờ'; break;
            case 'day': case 'days': case 'd': u = 'ngày'; break;
            case 'week': case 'weeks': case 'w': u = 'tuần'; break;
            case 'month': case 'months': u = 'tháng'; break;
            case 'year': case 'years': case 'y': u = 'năm'; break;
        }
        return `${val} ${u}`;
    }
    
    // Nếu AI chỉ ném mỗi số mà quên unit, mặc định là 'ngày'
    return `${val} ngày`;
};
// -------------------------------------------------------------

// (BẮT ĐẦU V11.11.0) - ĐẠI TU HÀM TÍNH THỜI GIAN (GIAI ĐOẠN 1)
/**
 * Chuyển đổi chuỗi thời hạn (ví dụ: "15 minute", "vài ngày") sang mili giây.
 */
const parseDurationToMs = (durationStr) => {
    if (!durationStr || typeof durationStr !== 'string') return NaN;
    const str = durationStr.toLowerCase().trim();

    // 1. Xử lý các từ khóa Vĩnh Viễn (Giữ nguyên NaN để không bao giờ hết hạn)
    if (str.includes('vĩnh viễn') || str.includes('mãi mãi') || str.includes('không bao giờ') || str === 'vô hạn') {
        return NaN;
    }

    // 2. Xử lý các cụm từ tiếng Việt mờ hồ (Fuzzy Vietnamese)
    if (str.includes('vài ngày') || str.includes('mấy ngày')) return 3 * 24 * 60 * 60 * 1000;
    if (str.includes('nửa ngày')) return 12 * 60 * 60 * 1000;
    if (str.includes('vài giờ') || str.includes('vài tiếng') || str.includes('mấy tiếng')) return 3 * 60 * 60 * 1000;
    if (str.includes('một lúc') || str.includes('một lát') || str.includes('chốc lát') || str.includes('tạm thời')) return 30 * 60 * 1000;
    if (str.includes('hôm nay') || str.includes('ngày mai') || str.includes('qua đêm')) return 24 * 60 * 60 * 1000;
    if (str.includes('vài tuần') || str.includes('mấy tuần')) return 3 * 7 * 24 * 60 * 60 * 1000;
    if (str.includes('vài tháng') || str.includes('mấy tháng')) return 3 * 30 * 24 * 60 * 60 * 1000;

    // --- (FIX ĐA VŨ TRỤ) Chuyển đổi các định lượng thời gian siêu lớn hoặc học đường ---
    let strVal = str.replace(/vạn/g, '0000').replace(/ngàn|thiên/g, '000').replace(/trăm/g, '00');
    if (strVal.includes('học kỳ')) return 4 * 30 * 24 * 60 * 60 * 1000;
    if (strVal.includes('năm học')) return 9 * 30 * 24 * 60 * 60 * 1000;
    if (strVal.includes('khóa')) return 30 * 24 * 60 * 60 * 1000;
    if (strVal.includes('thế kỷ')) return 100 * 365 * 24 * 60 * 60 * 1000;

    // 3. Phân tích chuỗi số và đơn vị chuẩn
    const parts = str.split(/\s+/);
    let value = parseInt(parts[0], 10);
    // Xử lý đơn vị: 's' đứng một mình là giây (second), không phải số nhiều
    const rawUnit = parts[1] || 'hour';
    // Nếu rawUnit là 's' đứng một mình → giây; 'ms' → millisecond; còn lại xóa 's' cuối (số nhiều)
    let unit = rawUnit === 's' ? 'second' : (rawUnit === 'ms' ? 'ms' : rawUnit.replace(/s$/, ''));

    // 4. Nếu KHÔNG TÌM THẤY SỐ (Bị lỗi parse), kích hoạt Fallback An Toàn
    // Thay vì trả về NaN (Vĩnh viễn), ta gán cho nó một hạn sử dụng mặc định dựa trên từ khóa
    if (isNaN(value)) {
        if (str.includes('ngày')) return 24 * 60 * 60 * 1000;
        if (str.includes('giờ') || str.includes('tiếng')) return 60 * 60 * 1000;
        if (str.includes('phút')) return 15 * 60 * 1000;
        if (str.includes('tuần')) return 7 * 24 * 60 * 60 * 1000;
        if (str.includes('tháng')) return 30 * 24 * 60 * 60 * 1000;
        if (str.includes('năm')) return 365 * 24 * 60 * 60 * 1000;
        
        // Cứu cánh cuối cùng: 1 ngày (Tránh kẹt vĩnh viễn)
        return 24 * 60 * 60 * 1000; 
    }

    // 5. Tính toán theo đơn vị
    switch (unit) {
        case 'second': case 'giây': return value * 1000;
        case 'ms': return value;
        case 'minute': case 'phút': case 'm': return value * 60 * 1000;
        case 'hour': case 'giờ': case 'tiếng': case 'h': return value * 60 * 60 * 1000;
        case 'day': case 'ngày': case 'd': return value * 24 * 60 * 60 * 1000;
        case 'week': case 'tuần': case 'w': return value * 7 * 24 * 60 * 60 * 1000;
        case 'month': case 'tháng': return value * 30 * 24 * 60 * 60 * 1000; 
        case 'year': case 'năm': case 'y': return value * 365 * 24 * 60 * 60 * 1000;
        default: return value * 60 * 60 * 1000; // Mặc định là giờ nếu không rõ
    }
};
// (KẾT THÚC V11.11.0)

/**
 * Chuyển worldTime object sang Date đúng năm, tránh lỗi JS cổ điển:
 * new Date(1, 0, 1) → năm 1901 (sai!). Phải dùng setFullYear.
 */
const worldTimeToDate = (wt) => {
    const d = new Date(0);
    d.setFullYear(wt.year, wt.month - 1, wt.day);
    d.setHours(wt.hour || 0, wt.minute || 0, 0, 0);
    return d;
};

// (MỚI V11.5.0) - Hàm Helper Phân loại Cảm xúc
const categorizeEmotion = (emotionName) => {
    const text = String(emotionName ?? '').toLowerCase();
    const positive = ['thiện cảm', 'yêu', 'thích', 'tôn trọng', 'ngưỡng mộ', 'tin tưởng', 'biết ơn', 'quan tâm', 'hứng thú'];
    const negative = ['ác cảm', 'ghét', 'thù hận', 'khinh thường', 'tức giận', 'thất vọng', 'đề phòng', 'nghi ngờ', 'sợ hãi'];
    
    if (positive.some(k => text.includes(k))) return 'positive';
    if (negative.some(k => text.includes(k))) return 'negative';
    return 'neutral';
};

function knowledgeReducer(state, action) {
  // SỬA LỖI TỐI ƯU HIỆU SUẤT (V11.8.1): 
  // Thay thế JSON.parse/stringify đắt đỏ bằng structuredClone (chạy nhanh hơn và tối ưu bộ nhớ hơn rất nhiều).
  let newState = typeof structuredClone === 'function' ? structuredClone(state) : JSON.parse(JSON.stringify(state));

  switch (action.type) {
    // === CÁC HÀNH ĐỘNG CƠ BẢN ===
    case 'RESET_KNOWLEDGE':
      return initialKnowledgeBase;
    case 'SET_ALL_KNOWLEDGE':
      return action.payload;

    // === QUẢN LÝ THỰC THỂ (LORE) ===
    case 'ADD_OR_UPDATE_LORE': {
      const { category, data } = action.payload;
      const uniqueKey = data.Name || data.NPC || data.name || data.title;
      const normalizedUniqueKey = removeVietnameseAccents(uniqueKey.trim().toLowerCase());

      // (FIX) RAG Protection: Ngăn AI dùng [LORE_NPC] đè bẹp Từ Điển Bách Khoa
      if ((category === 'npcs' || category === 'companions') && newState.encyclopedia) {
          const encEntry = newState.encyclopedia.find(e =>
               e.keys.split(',').map(k => removeVietnameseAccents(k.trim().toLowerCase())).includes(normalizedUniqueKey)
          );
          if (encEntry) {
              let extractedPersonality = data.Personality;
              const pMatch = encEntry.content.match(/\[Tính\s*cách\]\s*:\s*([^|]+)/i) || encEntry.content.match(/Tính\s*cách[\s:]+([^.]+)/i);
              if (pMatch) extractedPersonality = pMatch[1].trim();

              data.Description = encEntry.content; // Ép dùng mô tả chuẩn của Từ điển
              data.Personality = extractedPersonality; // Ép dùng tính cách chuẩn
          }
      }

      // (BẮT ĐẦU V10.1.0) - Thêm logic isInScene
      if (category === 'npcs') {
          // (FIX BÓNG MA V18.0): Đổi mặc định thành FALSE. AI vứt thẻ LORE_NPC bừa bãi sẽ không làm NPC hiện ra. Bắt buộc phải có ENTERS_SCENE.
          data.isInScene = data.isInScene === undefined ? false : (data.isInScene === 'true' || data.isInScene === true); 
      } else if (category === 'companions') {
          data.isInScene = data.isInScene === undefined ? true : data.isInScene; // Mặc định Đồng hành có mặt
      }
      // (KẾT THÚC V10.1.0)

      const existingIndex = newState[category].findIndex(item => 
          (item.Name && removeVietnameseAccents(item.Name.trim().toLowerCase()) === normalizedUniqueKey) ||
          (item.name && removeVietnameseAccents(item.name.trim().toLowerCase()) === normalizedUniqueKey) ||
          (item.title && removeVietnameseAccents(item.title.trim().toLowerCase()) === normalizedUniqueKey)
      );
      
      if (existingIndex > -1) {
        newState[category][existingIndex] = { ...newState[category][existingIndex], ...data };
      } else {
        if (category === 'npcs' || category === 'companions') {
            const newEntity = {
                id: crypto.randomUUID(),
                ...data,
                statuses: data.statuses || [],
                relationship: data.relationship || {},
                plan: data.plan || [],
                coreMemories: data.coreMemories || [],
                isInScene: data.isInScene
            };
            newState[category].push(newEntity);
        } else {
             newState[category].push(data);
        }
      }
      return newState;
    }
    
    case 'UPDATE_TITLE': {
        const { OldName, NewName, Scope, Faction, Tone, Effect, Description } = action.payload;
        const normalizedOld = removeVietnameseAccents((OldName || '').toLowerCase().trim());
        const index = newState.titles.findIndex(t => removeVietnameseAccents((t.Name || '').toLowerCase().trim()) === normalizedOld);
        
        if (index > -1) {
            if (NewName !== undefined) newState.titles[index].Name = NewName;
            if (Scope !== undefined) newState.titles[index].Scope = Scope;
            if (Faction !== undefined) newState.titles[index].Faction = Faction;
            if (Tone !== undefined) newState.titles[index].Tone = Tone;
            if (Effect !== undefined) newState.titles[index].Effect = Effect;
            if (Description !== undefined) newState.titles[index].Description = Description; // (MỚI) Lưu lại mô tả
        }
        return newState;
    }

    case 'LORE_UPDATE': {
        const { Type, Name, Field, NewValue } = action.payload;
        let categoryKey = '';
        switch (Type.toLowerCase()) {
            case 'npc': categoryKey = 'npcs'; break;
            case 'location': categoryKey = 'locations'; break;
            case 'item': categoryKey = 'items'; break;
            default: return state; // Không làm gì nếu Type không hợp lệ
        }

        const normalizedName = removeVietnameseAccents(Name.trim().toLowerCase());
        const itemIndex = newState[categoryKey].findIndex(item => removeVietnameseAccents((item.Name || '').trim().toLowerCase()) === normalizedName);
        
        if (itemIndex > -1) {
            // (SỬA LỖI V10.1.34) - Xử lý đặc biệt cho trường 'Plan' để tránh crash
            if (Field === 'Plan' && typeof NewValue === 'string') {
                // (FIX LỖ HỔNG 3) Giữ nguyên trạng thái completed của kế hoạch cũ
                const oldPlan = newState[categoryKey][itemIndex].Plan || [];
                const planArray = NewValue.split(';')
                    .map(text => text.trim())
                    .filter(text => text.length > 0)
                    .map(text => { 
                        const existingStep = oldPlan.find(p => p.text === text);
                        return { text, completed: existingStep ? existingStep.completed : false };
                    });
                newState[categoryKey][itemIndex][Field] = planArray;
            } else {
                newState[categoryKey][itemIndex][Field] = NewValue;
                // (FIX BÓNG MA MÔ TẢ V18.2.0) Ép đồng bộ cả biến description chữ thường
                if (Field.toLowerCase() === 'description') {
                    newState[categoryKey][itemIndex].Description = NewValue;
                    newState[categoryKey][itemIndex].description = NewValue;
                }
            }
        } else {
            // Nếu không tìm thấy, tự động tạo mới
            // (Cũng áp dụng logic Plan cho tạo mới nếu cần, nhưng thường tạo mới dùng LORE_NPC)
            newState[categoryKey].push({ id: crypto.randomUUID(), Name, [Field]: NewValue });
        }
        return newState;
    }

    // === QUẢN LÝ LORE CHUNG TỐI ƯU (GIAI ĐOẠN 1) ===
    case 'EDIT_GENERIC_LORE': {
        const { category, id, newData } = action.payload;
        if (newState[category]) {
            const itemIndex = newState[category].findIndex(item => item.id === id);
            if (itemIndex > -1) {
                // Ghi đè dữ liệu mới nhưng BẮT BUỘC giữ nguyên id gốc
                newState[category][itemIndex] = { ...newState[category][itemIndex], ...newData, id }; 
            } else {
                // (MỚI) Thêm mới nếu không tồn tại (Dùng cho nút Thêm thủ công trên giao diện)
                newState[category].unshift({ ...newData, id: id || crypto.randomUUID() });
            }
        }
        return newState;
    }

    case 'DELETE_GENERIC_LORE': {
        const { category, id } = action.payload;
        if (newState[category]) {
            // Lọc bỏ phần tử có id trùng khớp
            newState[category] = newState[category].filter(item => item.id !== id);
        }
        return newState;
    }

    // === QUẢN LÝ ĐA VŨ TRỤ (GIAI ĐOẠN 2) ===
    case 'REALM_ASCENSION': {
        // Thanh tẩy thế giới: Xóa sạch NPC, Địa điểm và Mối quan hệ ở thế giới cũ
        // Giữ lại: Đồng hành (companions), Túi đồ (inventory), Kỹ năng (skills), Trạng thái (status)
        newState.npcs = [];
        newState.locations = [];
        newState.relationships = {};
        return newState;
    }

    // (BẮT ĐẦU V10.1.0) - Thêm action quản lý cảnh
    case 'NPC_ENTERS_SCENE':
    case 'NPC_LEAVES_SCENE': {
        const { Name } = action.payload;
        const isInScene = action.type === 'NPC_ENTERS_SCENE';
        
        // (FIX GIAI ĐOẠN 2) Hỗ trợ tách chuỗi bằng dấu phẩy cho nhiều NPC
        const namesArray = Name.split(',').map(n => n.trim()).filter(n => n.length > 0);
        
        namesArray.forEach(singleName => {
            const npcIndex = newState.npcs.findIndex(npc => npc.Name.toLowerCase() === singleName.toLowerCase());
            if (npcIndex > -1) {
                newState.npcs[npcIndex].isInScene = isInScene;
            }
        });
        return newState;
    }

    // (MỚI V11.4.0) - Dọn dẹp toàn bộ NPC khỏi cảnh
    case 'SCENE_CLEARED': {
        // Xóa sự hiện diện của tất cả NPC (Đồng hành vẫn đi theo nên không ảnh hưởng companions)
        newState.npcs = newState.npcs.map(npc => ({ ...npc, isInScene: false }));
        return newState;
    }

    // === QUẢN LÝ NPC (Nâng cao) ===
    case 'DELETE_NPC': { // Dùng cho CharacterInfoModal
        const npcNameToDelete = action.payload;
        newState.npcs = newState.npcs.filter(npc => npc.Name !== npcNameToDelete);
        newState.companions = newState.companions.filter(comp => comp.Name !== npcNameToDelete);
        if (newState.relationships && newState.relationships[npcNameToDelete]) {
            delete newState.relationships[npcNameToDelete];
        }
        return newState;
    }
    
    case 'UPDATE_XUNGHO': { // Dùng cho EditXungHoModal
        const { npcName, player, npc } = action.payload;
        const npcIndex = newState.npcs.findIndex(n => n.Name === npcName);
        if (npcIndex > -1) {
            newState.npcs[npcIndex].XungHoPlayer = player;
            newState.npcs[npcIndex].XungHoNPC = npc;
        }
        return newState;
    }

    case 'UPDATE_NPC_IDENTITY': {
        const { OldName, NewName, ...otherUpdates } = action.payload;
        const npcIndex = newState.npcs.findIndex(npc => npc.Name.toLowerCase() === OldName.toLowerCase());
        if (npcIndex > -1) {
            newState.npcs[npcIndex] = { ...newState.npcs[npcIndex], ...otherUpdates, Name: NewName };
            if (newState.relationships && newState.relationships[OldName]) {
                newState.relationships[NewName] = newState.relationships[OldName];
                delete newState.relationships[OldName];
            }
             // (FIX LỖ HỔNG 2) Di chuyển cả Sổ Thù Vặt (Quan hệ chéo NPC)
            if (newState.npcRelationships) {
                if (newState.npcRelationships[OldName]) {
                    newState.npcRelationships[NewName] = newState.npcRelationships[OldName];
                    delete newState.npcRelationships[OldName];
                }
                Object.keys(newState.npcRelationships).forEach(subj => {
                    if (newState.npcRelationships[subj][OldName]) {
                        newState.npcRelationships[subj][NewName] = newState.npcRelationships[subj][OldName];
                        delete newState.npcRelationships[subj][OldName];
                    }
                });
            }
        }
        return newState;
    }

    case 'ADD_NPC_MEMORY': {
        const { npcName, memory } = action.payload;
        let npcIndex = newState.npcs.findIndex(npc => npc.Name.toLowerCase() === npcName.toLowerCase());
        
        // --- KHẮC PHỤC LỖI "MẤT NÃO TRONG INTERLUDE" (AUTO-INSTANTIATE) ---
        // Nếu NPC chưa tồn tại, tự động vớt từ Từ Điển ra và khởi tạo ngầm
        if (npcIndex === -1) {
            const encEntry = newState.encyclopedia?.find(e => 
                e.keys.split(',').map(k => removeVietnameseAccents(k.trim().toLowerCase())).includes(removeVietnameseAccents(npcName.toLowerCase()))
            );
            
            let extractedPersonality = "";
            const encContent = encEntry ? encEntry.content : "Chưa có thông tin chi tiết (Tự động khởi tạo từ Ký ức ngầm).";
            
            if (encEntry) {
                // Tự động moi Tính cách từ Từ điển (Hỗ trợ cả format đoạn văn cũ và format thẻ mới)
                const pMatch = encContent.match(/\[Tính\s*cách\]\s*:\s*([^|]+)/i) || encContent.match(/Tính\s*cách[\s:]+([^.]+)/i);
                if (pMatch) extractedPersonality = pMatch[1].trim();
            }
            
            // (FIX CLONE NPC) Lấy tên chuẩn từ khóa đầu tiên trong từ điển nếu có, không dùng tên trôi nổi
            const primaryName = encEntry ? encEntry.keys.split(',')[0].trim() : npcName; // Đối với UPDATE_NPC_FIELD thì dùng : name; thay vì npcName
            
            const newNpc = {
                id: crypto.randomUUID(),
                Name: npcName,
                Description: encContent,
                Personality: extractedPersonality, Goal: "", Beliefs: "", Plan: [],
                recentMemories: [], coreMemories: [], statuses: [], relationship: {},
                isInScene: false // Bắt buộc false vì họ đang ở Off-screen
            };
            newState.npcs.push(newNpc);
            npcIndex = newState.npcs.length - 1; // Trỏ index vào NPC vừa tạo
        }
        // (KẾT THÚC V10.1.0)

        if (npcIndex > -1) {
            if (!newState.npcs[npcIndex].recentMemories) {
                newState.npcs[npcIndex].recentMemories = [];
            }
            newState.npcs[npcIndex].recentMemories.unshift({ id: crypto.randomUUID(), content: memory });
            // (FIX V14.10) Nâng cấp bộ nhớ ngắn hạn của NPC từ 3 lên 5 để hội thoại dài mượt mà hơn
            if (newState.npcs[npcIndex].recentMemories.length > 5) {
                newState.npcs[npcIndex].recentMemories.pop();
            }
        }
        return newState;
    }
    
    case 'UPDATE_NPC_FIELD': { // Dùng cho PLAN và CORE_MEMORY
        const { name, field, value } = action.payload;
        // Fix nhỏ: Đổi so sánh tuyệt đối thành so sánh không phân biệt hoa thường cho chắc chắn
        let npcIndex = newState.npcs.findIndex(npc => npc.Name.toLowerCase() === name.toLowerCase());
        
        // --- KHẮC PHỤC LỖI "MẤT NÃO TRONG INTERLUDE" (AUTO-INSTANTIATE) ---
        if (npcIndex === -1) {
            const encEntry = newState.encyclopedia?.find(e => 
                e.keys.split(',').map(k => removeVietnameseAccents(k.trim().toLowerCase())).includes(removeVietnameseAccents(name.toLowerCase()))
            );
            
            let extractedPersonality = "";
            const encContent = encEntry ? encEntry.content : "Chưa có thông tin chi tiết (Tự động khởi tạo từ Cập nhật ngầm).";
            
            if (encEntry) {
                // Tự động moi Tính cách từ Từ điển (Hỗ trợ cả format đoạn văn cũ và format thẻ mới)
                const pMatch = encContent.match(/\[Tính\s*cách\]\s*:\s*([^|]+)/i) || encContent.match(/Tính\s*cách[\s:]+([^.]+)/i);
                if (pMatch) extractedPersonality = pMatch[1].trim();
            }
            
            const newNpc = {
                id: crypto.randomUUID(),
                Name: name,
                Description: encContent,
                Personality: extractedPersonality, Goal: "", Beliefs: "", Plan: [],
                recentMemories: [], coreMemories: [], statuses: [], relationship: {},
                isInScene: false
            };
            newState.npcs.push(newNpc);
            npcIndex = newState.npcs.length - 1;
        }
        // ----------------------------------------------------------------

        if (npcIndex > -1) {
            if (field === 'Plan') {
                // SỬA LỖI (V11.8.2): Giữ nguyên trạng thái completed của các bước kế hoạch cũ khi chỉnh sửa
                const oldPlan = newState.npcs[npcIndex].Plan || [];
                newState.npcs[npcIndex].Plan = (value || '').split(';')
                    .map(text => text.trim()).filter(text => text.length > 0)
                    .map(text => {
                        const existingStep = oldPlan.find(p => p.text === text);
                        return { text, completed: existingStep ? existingStep.completed : false };
                    });
            } else if (field === 'coreMemories') {
                if (!newState.npcs[npcIndex].coreMemories) newState.npcs[npcIndex].coreMemories = [];
                newState.npcs[npcIndex].coreMemories.push(value);
            } else {
                newState.npcs[npcIndex][field] = value;
            }
        }
        return newState;
    }

    case 'UPDATE_NPC_STATUS': {
        const { npcName, status, removeStatusName, updateStatus } = action.payload;
        
        let npcIndex = newState.npcs.findIndex(npc => npc.Name.toLowerCase() === npcName.toLowerCase());
        let targetArray = newState.npcs;
        
        if (npcIndex === -1) {
            npcIndex = newState.companions.findIndex(comp => comp.Name.toLowerCase() === npcName.toLowerCase());
            targetArray = newState.companions;
        }

        if (npcIndex > -1) {
            if (!targetArray[npcIndex].statuses) targetArray[npcIndex].statuses = [];
            
            if (status) { // (FIX TUYỆT ĐỐI) Xử lý gộp cả Thêm Mới và Cập Nhật từ giao diện UI
                status.effects = status.effects || status.Effects;
                status.source = status.source || status.Source;
                status.duration = status.duration || status.Duration;
                status.description = status.description || status.Description; // Đồng bộ đầu vào
                status.type = inferStatusType(status);
                
                if (!status.addedTime) {
                    status.addedTime = worldTimeToDate(state.worldTime).toISOString();
                }
                // Sync remainingMs nếu chưa có
                if (status.duration && !status.remainingMs) {
                    const dms = parseDurationToMs(status.duration);
                    if (!isNaN(dms) && dms > 0) status.remainingMs = dms;
                }

                // Nhận diện thông minh bằng ID (để ghi đè) hoặc Tên (để tương thích AI)
                const existingIndex = targetArray[npcIndex].statuses.findIndex(s => (s.id && s.id === status.id) || s.name === status.name);
                
                if (existingIndex > -1) {
                    const oldS = targetArray[npcIndex].statuses[existingIndex];
                    targetArray[npcIndex].statuses[existingIndex] = {
                        ...oldS,
                        ...status,
                        // (FIX CHÍ MẠNG) Ghi đè vào CẢ BIẾN HOA VÀ THƯỜNG để UI không móc lầm rác cũ lên
                        description: status.description || oldS.description,
                        Description: status.description || oldS.description,
                        effects: status.effects || oldS.effects,
                        Effects: status.effects || oldS.effects,
                        source: status.source || oldS.source,
                        Source: status.source || oldS.source,
                        duration: status.duration || oldS.duration,
                        Duration: status.duration || oldS.duration
                    };
                }
                else targetArray[npcIndex].statuses.push(status);

            } else if (removeStatusName) { // Xóa
                targetArray[npcIndex].statuses = targetArray[npcIndex].statuses.filter(s => s.name.toLowerCase() !== removeStatusName.toLowerCase());
            } else if (updateStatus) { // Cập nhật (Tương thích lệnh AI)
                 // (FIX SIÊU NHẠY) Dùng getNcProp để càn quét mọi kiểu tự chế biến (NewDesc, desc...) của AI
                 const oldName = getNcProp(updateStatus, 'Name') || getNcProp(updateStatus, 'OldName');
                 const newName = getNcProp(updateStatus, 'NewName') || oldName;
                 const newDesc = getNcProp(updateStatus, 'NewDescription') || getNcProp(updateStatus, 'Description');
                 const newEffects = getNcProp(updateStatus, 'NewEffects') || getNcProp(updateStatus, 'Effects');
                 const newSource = getNcProp(updateStatus, 'NewSource') || getNcProp(updateStatus, 'Source');
                 const newDuration = getNcProp(updateStatus, 'NewDuration') || getNcProp(updateStatus, 'Duration');
                 const newType = getNcProp(updateStatus, 'Type'); 

                 const statusIndex = targetArray[npcIndex].statuses.findIndex(s => s.name === oldName || s.Name === oldName);
                 if (statusIndex > -1) {
                     if (newDesc) {
                         targetArray[npcIndex].statuses[statusIndex].description = newDesc;
                         targetArray[npcIndex].statuses[statusIndex].Description = newDesc; // Khóa mõm UI
                     }
                     if (newEffects) {
                         targetArray[npcIndex].statuses[statusIndex].effects = newEffects;
                         targetArray[npcIndex].statuses[statusIndex].Effects = newEffects;
                     }
                     if (newSource) {
                         targetArray[npcIndex].statuses[statusIndex].source = newSource;
                         targetArray[npcIndex].statuses[statusIndex].Source = newSource;
                     }
                     if (newDuration) {
                         targetArray[npcIndex].statuses[statusIndex].duration = newDuration;
                         targetArray[npcIndex].statuses[statusIndex].Duration = newDuration;
                     }
                     if (newType) targetArray[npcIndex].statuses[statusIndex].type = newType; 
                     targetArray[npcIndex].statuses[statusIndex].name = newName;
                     targetArray[npcIndex].statuses[statusIndex].Name = newName;
                 }
            }
        }
        return newState;
    }

    case 'UPDATE_NPC_SKILL': {
        const { npcName, skill, removeSkillName, updateSkill } = action.payload;
        let npcIndex = newState.npcs.findIndex(npc => npc.Name.toLowerCase() === npcName.toLowerCase());
        let targetArray = newState.npcs;
        
        if (npcIndex === -1) {
            npcIndex = newState.companions.findIndex(comp => comp.Name.toLowerCase() === npcName.toLowerCase());
            targetArray = newState.companions;
        }

        if (npcIndex > -1) {
            if (!targetArray[npcIndex].skills) targetArray[npcIndex].skills = [];
            
            if (skill) { // (FIX TUYỆT ĐỐI) Xử lý gộp cả Thêm Mới và Cập Nhật từ giao diện UI
                // Nhận diện thông minh bằng ID (để ghi đè) hoặc Tên (để tương thích AI)
                const existingIndex = targetArray[npcIndex].skills.findIndex(s => (s.id && s.id === skill.id) || s.Name === skill.Name);
                if (existingIndex > -1) {
                    targetArray[npcIndex].skills[existingIndex] = { ...targetArray[npcIndex].skills[existingIndex], ...skill };
                } else {
                    targetArray[npcIndex].skills.push(skill);
                }
            } else if (removeSkillName) { // Xóa
                targetArray[npcIndex].skills = targetArray[npcIndex].skills.filter(s => s.Name.toLowerCase() !== removeSkillName.toLowerCase());
            } else if (updateSkill) { // Cập nhật (Tương thích lệnh AI)
                 const oldName = updateSkill.OldName || updateSkill.Name;
                 const skillIndex = targetArray[npcIndex].skills.findIndex(s => s.Name === oldName);
                 if (skillIndex > -1) {
                     targetArray[npcIndex].skills[skillIndex] = { ...targetArray[npcIndex].skills[skillIndex], ...updateSkill };
                     if (updateSkill.NewName) targetArray[npcIndex].skills[skillIndex].Name = updateSkill.NewName;
                     
                     // (FIX BÓNG MA KỸ NĂNG NPC) Đồng bộ ghi đè cả chữ Hoa lẫn chữ Thường
                     const newDesc = updateSkill.NewDescription || updateSkill.Description || updateSkill.description;
                     if (newDesc) {
                         targetArray[npcIndex].skills[skillIndex].Description = newDesc;
                         targetArray[npcIndex].skills[skillIndex].description = newDesc;
                     }
                 }
            }
        }
        return newState;
    }

    // === QUẢN LÝ NHÂN VẬT CHÍNH (Trạng thái, Kỹ năng, Vật phẩm) ===
    case 'ADD_STATUS': {
        const newStatus = action.payload;

        // --- KHẮC PHỤC LỖI AI TỰ CHẾ THÊM CHỮ "NEW" CHO EFFECTS, SOURCE, DURATION ---
        newStatus.effects = newStatus.NewEffects || newStatus.new_effects || newStatus.effects || newStatus.Effects;
        newStatus.source = newStatus.NewSource || newStatus.new_source || newStatus.source || newStatus.Source;
        newStatus.duration = newStatus.NewDuration || newStatus.new_duration || newStatus.duration || newStatus.Duration;
        newStatus.description = newStatus.NewDescription || newStatus.new_description || newStatus.description || newStatus.Description;
        
        // [MỚI] ÉP VIẾT HOA ĐÚNG CHUẨN UI GAME CHO TÊN TRẠNG THÁI
        newStatus.name = toTitleCase(newStatus.NewName || newStatus.new_name || newStatus.name || newStatus.Name);
        // ------------------------------------------------------

        newStatus.type = inferStatusType(newStatus);
        
        // Đóng dấu thời gian game (dùng worldTimeToDate để tránh lỗi JS năm < 100)
        newStatus.addedTime = worldTimeToDate(state.worldTime).toISOString();
        // Lưu thêm remainingMs = durationMs ban đầu để tick per-turn chính xác
        if (newStatus.duration) {
            const dms = parseDurationToMs(newStatus.duration);
            if (!isNaN(dms) && dms > 0) newStatus.remainingMs = dms;
        }

        // Xóa group cũ nếu có
        if (newStatus.group) {
            newState.playerStatus = newState.playerStatus.filter(s => s.group !== newStatus.group);
        }
        
        // --- (MỚI FIX V15.5) HỆ THỐNG SMART MERGE - CHỐNG RÁC TRẠNG THÁI ---
        const normalizedNewName = removeVietnameseAccents((newStatus.name || '').toLowerCase().trim());
        const getCoreName = (str) => str.replace(/\s*\(.*?\)\s*/g, '').trim(); // Bóc bỏ cụm trong ngoặc (VD: "(DOMS)")
        const coreNewName = getCoreName(normalizedNewName);

        const existingIndex = newState.playerStatus.findIndex(s => {
            const currentName = removeVietnameseAccents((s.name || '').toLowerCase().trim());
            const coreCurrentName = getCoreName(currentName);
            
            // 1. Trùng tên y hệt tuyệt đối
            if (currentName === normalizedNewName) return true;
            
            // 2. Chứa nhau (VD: "Béo phì" vs "Béo phì độ 3", "Vững chãi" vs "Vững chãi (Mã bộ)")
            // Điều kiện: Lõi tên phải dài > 3 ký tự để tránh match nhầm các từ vô nghĩa
            if (coreNewName.length > 3 && coreCurrentName.length > 3) {
                if (coreNewName.includes(coreCurrentName) || coreCurrentName.includes(coreNewName)) return true;
            }
            return false;
        });

        if (existingIndex > -1) {
            // Nếu phát hiện trùng/cùng loại -> GHI ĐÈ cái cũ để cập nhật mức độ/thời gian
            // --- (FIX V15.6) BẢO TOÀN THUỘC TÍNH (EFFECTS, SOURCE) NẾU AI LƯỜI GHI ---
            const oldStatus = newState.playerStatus[existingIndex];
            newState.playerStatus[existingIndex] = {
                ...oldStatus,
                ...newStatus,
                description: newStatus.description || oldStatus.description,
                effects: newStatus.effects || oldStatus.effects,
                source: newStatus.source || oldStatus.source,
                id: oldStatus.id // Giữ lại ID cũ để UI không bị giật chớp
            };
        } else {
            // Nếu hoàn toàn mới -> THÊM MỚI
            newState.playerStatus.push(newStatus);
        }
        // ------------------------------------------------------------------

        return newState;
    }
    
    case 'REMOVE_STATUS_BY_NAME': {
        // (FIX V15.5) Cạo sạch dấu tiếng Việt trước khi so sánh để AI không xóa hụt
        const targetName = removeVietnameseAccents((action.payload.Name || '').toLowerCase().trim());
        newState.playerStatus = newState.playerStatus.filter(s => 
            removeVietnameseAccents((s.name || '').toLowerCase().trim()) !== targetName
        );
        return newState;
    }
    
    case 'REMOVE_STATUS_BY_ID': { // Dùng cho modal
        newState.playerStatus = newState.playerStatus.filter(s => s.id !== action.payload);
        return newState;
    }

    // --- TICK_STATUS: Gọi sau mỗi lượt — giảm thời gian còn lại, xóa hết hạn ---
    // action.payload = { elapsedMs: number } — số ms thời gian game đã trôi qua trong lượt này
    case 'TICK_STATUS': {
        const elapsedMs = (action.payload && action.payload.elapsedMs > 0) ? action.payload.elapsedMs : 0;

        const tickStatuses = (statusArray) => {
            if (!statusArray || !Array.isArray(statusArray)) return [];
            return statusArray
                .map(s => {
                    // Vĩnh viễn / không có duration → giữ nguyên
                    if (!s.duration) return s;
                    const durationMs = parseDurationToMs(s.duration);
                    if (isNaN(durationMs)) return s; // từ khóa "vô hạn" → NaN → giữ

                    // Khởi tạo remainingMs nếu chưa có (trạng thái cũ chưa được tick)
                    const currentRemaining = (s.remainingMs != null && s.remainingMs >= 0)
                        ? s.remainingMs
                        : durationMs;

                    if (elapsedMs === 0) {
                        // Không có TIME_PASSES: chỉ sync remainingMs nếu chưa có
                        return s.remainingMs != null ? s : { ...s, remainingMs: currentRemaining };
                    }

                    const newRemaining = currentRemaining - elapsedMs;
                    if (newRemaining <= 0) return null; // Hết hạn — đánh dấu xóa
                    return { ...s, remainingMs: newRemaining };
                })
                .filter(Boolean);
        };

        newState.playerStatus = tickStatuses(newState.playerStatus);

        // Tick NPC statuses
        if (newState.npcs) {
            newState.npcs = newState.npcs.map(npc => ({
                ...npc,
                statuses: tickStatuses(npc.statuses || [])
            }));
        }
        if (newState.companions) {
            newState.companions = newState.companions.map(c => ({
                ...c,
                statuses: tickStatuses(c.statuses || [])
            }));
        }

        return newState;
    }

    case 'UPDATE_STATUS': {
        const payload = action.payload;

        // (FIX TRÍ MẠNG) Dùng hàm getNcProp để càn quét triệt để mọi lỗi biến của AI
        const oldName = getNcProp(payload, 'Name') || getNcProp(payload, 'OldName') || getNcProp(payload, 'name');
        const newName = getNcProp(payload, 'NewName') || oldName;
        const newDescription = getNcProp(payload, 'NewDescription') || getNcProp(payload, 'Description');
        const newEffects = getNcProp(payload, 'NewEffects') || getNcProp(payload, 'Effects');
        const newSource = getNcProp(payload, 'NewSource') || getNcProp(payload, 'Source');
        const newDuration = getNcProp(payload, 'NewDuration') || getNcProp(payload, 'Duration');

        // [MỚI] TÌM KIẾM THEO TÊN CHUẨN HÓA (Đã bỏ dấu)
        const normalizedOldName = removeVietnameseAccents((oldName || '').toLowerCase().trim());
        const statusIndex = newState.playerStatus.findIndex(s => 
            removeVietnameseAccents((s.name || s.Name || '').toLowerCase().trim()) === normalizedOldName
        );

        if (statusIndex > -1) {
            // Ép buộc ghi đè mô tả mới vào CẢ 2 BIẾN 'description' và 'Description'
            if (newDescription) {
                newState.playerStatus[statusIndex].description = newDescription;
                newState.playerStatus[statusIndex].Description = newDescription;
            }
            if (newEffects) {
                newState.playerStatus[statusIndex].effects = newEffects;
                newState.playerStatus[statusIndex].Effects = newEffects;
            }
            if (newSource) {
                newState.playerStatus[statusIndex].source = newSource;
                newState.playerStatus[statusIndex].Source = newSource;
            }
            if (newDuration) {
                newState.playerStatus[statusIndex].duration = newDuration;
                newState.playerStatus[statusIndex].Duration = newDuration;
            }

            newState.playerStatus[statusIndex] = {
                ...newState.playerStatus[statusIndex],
                // [MỚI] ÉP VIẾT HOA TÊN KHI CẬP NHẬT
                name: toTitleCase(newName),
                Name: toTitleCase(newName)
            };
        }
        return newState;
    }

    case 'CONSUME_ITEM': {
        newState.inventory = newState.inventory.filter(item => item.Name !== action.payload.Name);
        return newState;
    }

    case 'UPDATE_ITEM': {
        const itemIndex = newState.inventory.findIndex(item => item.Name === action.payload.Name);
        if (itemIndex > -1) {
            newState.inventory[itemIndex] = { ...newState.inventory[itemIndex], ...action.payload };
            // Tự động xóa nếu hết lượt dùng
            if (newState.inventory[itemIndex].Consumable && typeof newState.inventory[itemIndex].Uses === 'number' && newState.inventory[itemIndex].Uses <= 0) {
                 newState.inventory.splice(itemIndex, 1);
            }
        }
        return newState;
    }

    case 'LEVEL_UP_SKILL': {
        const { Name, NewName, NewDescription } = action.payload;
        let { NewLevel, NewTier, Tier } = action.payload;
        
        const skillIndex = newState.playerSkills.findIndex(s => (s.Name || s.name || '').toLowerCase() === (Name || '').toLowerCase());
        if (skillIndex > -1) {
            
            // --- BỘ MÁY NẮN XƯƠNG TỰ ĐỘNG (AUTO-SANITIZER) ---
            // Trị bệnh AI gửi nhầm Tier vào Level và ngược lại
            let actualNewLevel = (NewLevel || '').toString().trim();
            let actualNewTier = (NewTier || Tier || '').toString().trim();

            const tierKeywords = ['cơ bản', 'sơ cấp', 'trung cấp', 'cao cấp', 'đỉnh cấp', 'siêu cấp'];
            const levelKeywords = ['mới tập', 'làm quen', 'nghiệp dư', 'bán chuyên', 'chuyên nghiệp', 'tinh anh', 'chuyên gia', 'bậc thầy', 'siêu việt', 'nhập môn', 'sơ thành', 'tiểu thành', 'thành thục', 'tinh thông', 'đại thành', 'viên mãn', 'hóa cảnh', 'quy chân', 'sơ học', 'nhập vi', 'thông đạt', 'đại ngộ', 'đỉnh phong', 'cực cảnh', 'đạo cảnh', 'hóa đạo', 'tân binh', 'học việc', 'thợ phụ', 'thông thạo'];

            const isTier = (str) => tierKeywords.some(k => str.toLowerCase().includes(k));
            const isLevel = (str) => levelKeywords.some(k => str.toLowerCase().includes(k));

            // Nếu AI nhét Tier vào ô Level VÀ nhét Level vào ô Tier -> Tráo đổi lại!
            if (isTier(actualNewLevel) && (!isTier(actualNewTier) || isLevel(actualNewTier))) {
                const temp = actualNewLevel;
                actualNewLevel = actualNewTier;
                actualNewTier = temp;
                console.log(`[Auto-Sanitizer]: Đã tự động hoán đổi Level và Tier bị ngược của kỹ năng ${Name}`);
            }

            // Cạo sạch Cảnh Giới Tu Vi hoặc Phẩm Chất bị lọt vào
            const forbiddenKeywords = ['luyện khí', 'trúc cơ', 'kim đan', 'nguyên anh', 'hóa thần', 'luyện hư', 'hợp thể', 'đại thừa', 'độ kiếp', 'nhất phẩm', 'nhị phẩm', 'tam phẩm', 'tứ phẩm', 'ngũ phẩm', 'lục phẩm', 'thất phẩm', 'bát phẩm', 'cửu phẩm'];
            const stripForbidden = (str) => {
                let res = str;
                forbiddenKeywords.forEach(k => {
                    const regex = new RegExp(`\\b${k}\\b\\s*(sơ kỳ|trung kỳ|hậu kỳ|viên mãn)?`, 'gi');
                    res = res.replace(regex, '').trim();
                });
                return res.replace(/^[-:/,()\[\]]+|[-:/,()\[\]]+$/g, '').trim(); // Xóa dấu câu thừa 2 đầu
            };

            actualNewLevel = stripForbidden(actualNewLevel);
            actualNewTier = stripForbidden(actualNewTier);
            // -------------------------------------------------

            const oldLevelStr = (newState.playerSkills[skillIndex].level || '').toString();
            const newLevelStr = actualNewLevel;

            // (FIX LỖ HỔNG 3) Lớp khiên chống hạ cấp ĐA VŨ TRỤ (Hỗ trợ cả Số và Chữ)
            let shouldUpdateLevel = true;
            
            // Lọc ra chữ số từ cấp độ HOẶC dùng trọng số thứ bậc chữ (Đô thị/Tu tiên/Quân sự)
            const getRankWeight = (str) => {
                const s = str.toLowerCase();
                const match = s.match(/\d+/);
                if (match) return parseInt(match[0], 10);
                
                // Từ điển trọng số quy mô siêu lớn (Scale 1-20) cho Đa Vũ Trụ
                const textRanks = {
                    // BẬC 1: Bắt đầu / Đáy xã hội (Phế vật, mạt hạng)
                    'cặn bã': 1, 'học tra': 1, 'phế vật': 1, 'nhập môn': 1, 'sơ học': 1, 'sơ cấp': 1, 'thực tập': 1, 'binh nhì': 1, 'bất nhập lưu': 1, 'phàm': 1, 'f': 1, 'du côn': 1, 'nghiệp dư': 1, 'luyện khí': 1,
            
                    // BẬC 2-3: Tân binh / Kém
                    'học kém': 2, 'nhân viên': 2, 'binh nhất': 2, 'e': 2, 'lính mới': 2, 'lâu la': 2, 'trúc cơ': 2,
                    'tam lưu': 3, 'hạ sĩ': 3, 'd': 3, 'đàn em': 3, 'phụ tá': 3, 'kim đan': 3,
            
                    // BẬC 4-5: Trung bình / Có chút thành tựu
                    'trung bình': 4, 'trung cấp': 4, 'trung sĩ': 4, 'c': 4, 'đàn anh': 4, 'bán chuyên': 4, 'nguyên anh': 4,
                    'sơ thành': 5, 'thượng sĩ': 5, 'nhị lưu': 5, 'hoàng': 5, 'đại ca': 5, 'thợ chính': 5, 'hóa thần': 5,
            
                    // BẬC 6-7: Khá / Tinh Anh / Quản lý cấp thấp
                    'khá': 6, 'phó phòng': 6, 'thiếu úy': 6, 'b': 6, 'trùm khu vực': 6, 'chuyên nghiệp': 6, 'nhất lưu': 6, 'luyện hư': 6,
                    'tinh thông': 7, 'cao cấp': 7, 'trưởng phòng': 7, 'trung úy': 7, 'huyền': 7, 'a': 7, 'tuyển thủ': 7, 'hợp thể': 7,
            
                    // BẬC 8-9: Giỏi / Quản lý cấp trung / Chuyên gia
                    'giỏi': 8, 'đại úy': 8, 's': 8, 'nghệ nhân': 8, 'hậu thiên': 8, 'đại thừa': 8,
                    'đại thành': 9, 'phó giám đốc': 9, 'thiếu tá': 9, 'ss': 9, 'chuyên gia': 9, 'ngôi sao': 9, 'độ kiếp': 9,
            
                    // BẬC 10-11: Xuất sắc / Bậc thầy / Lãnh đạo
                    'học bá': 10, 'giám đốc': 10, 'trung tá': 10, 'địa': 10, 'sss': 10, 'siêu sao': 10, 'ông trùm': 10, 'tiên thiên': 10, 'chân tiên': 10,
                    'đại tá': 11, 'thần y': 11, 'tài phiệt': 11, 'uẩn khiếu': 11, 'kim tiên': 11,
            
                    // BẬC 12-13: Tông sư / Lãnh đạo cấp cao
                    'học thần': 12, 'viên mãn': 12, 'tổng giám đốc': 12, 'thiếu tướng': 12, 'thiên': 12, 'huyền thoại': 12, 'bố già': 12, 'tông sư': 12, 'luyện hồn': 12, 'thái ất': 12,
                    'trung tướng': 13, 'chủ tịch': 13, 'học giả': 13, 'đại tông sư': 13, 'đại la': 13,
            
                    // BẬC 14-15: Cực hạn nhân loại / Đỉnh phong phàm tục
                    'thủ khoa': 14, 'hóa cảnh': 14, 'đại tướng': 14, 'tiến sĩ': 14, 'thánh': 14, 'thông huyền': 14, 'tiên tôn': 14,
                    'nguyên soái': 15, 'thống soái': 15, 'tài phiệt toàn cầu': 15, 'giáo sư': 15, 'cầu chân': 15, 'võ tôn': 15, 'tiên đế': 15, 'ý cảnh': 15, 'siêu việt': 15, 'tuyệt đỉnh': 15,
            
                    // BẬC 16-17: Thoát phàm / Bán Thần (Giới hạn của vũ trụ cấp thấp)
                    'phản phác quy chân': 16, 'viện sĩ': 16, 'lãnh tụ': 16, 'á thần': 16, 'hợp đạo': 16, 'lĩnh vực': 16, 'hóa đạo': 16,
                    'truyền kỳ': 17, 'quốc sĩ': 17, 'thiên nhân': 17, 'bán thần': 17, 'thần tủy': 17, 'quy chân': 17,
            
                    // BẬC 18-20: Thần Minh / Tối Cao (Chỉ dành cho Fantasy/Tu tiên đỉnh cao)
                    'đạo cảnh': 18, 'chân thần': 18,
                    'thần vương': 19, 'chúa tể': 19,
                    'sáng thế': 20, 'thiên đạo': 20, 'vô cực': 20, 'tuyệt đối': 20
                };
                for (const [key, weight] of Object.entries(textRanks)) {
                    if (s.includes(key)) return weight;
                }
                return NaN;
            };
            
            const oldNum = getRankWeight(oldLevelStr);
            const newNum = getRankWeight(newLevelStr);
            
            const updatedTier = actualNewTier;
            const oldTier = newState.playerSkills[skillIndex].Tier;
            // Cho phép bypass hạ cấp Level NẾU kỹ năng tiến hóa Bậc (Tier)
            const isTierUpgrade = updatedTier && oldTier && updatedTier.toLowerCase() !== oldTier.toLowerCase();

            if (!isTierUpgrade && !isNaN(oldNum) && !isNaN(newNum)) {
                if (newNum < oldNum) {
                    shouldUpdateLevel = false;
                    console.warn(`[CHỐNG HẠ CẤP]: Đã chặn AI hạ cấp kỹ năng ${Name} từ ${oldNum} xuống ${newNum}`);
                }
            } else if (newLevelStr.trim() === '') {
                shouldUpdateLevel = false;
            }

            // CHỈ chặn việc ghi đè ô Level, CÒN LẠI PHẢI ĐƯỢC CẬP NHẬT TẤT CẢ!
            if (shouldUpdateLevel && newLevelStr) {
                newState.playerSkills[skillIndex].level = actualNewLevel;
            }
            
            // LUÔN LUÔN cho phép cập nhật Mô tả, Bậc, Tên dù Level có bị chặn đi chăng nữa
            if (NewDescription) {
                 // (FIX BÓNG MA KỸ NĂNG) Đồng bộ ghi đè cả chữ Hoa lẫn chữ Thường
                 newState.playerSkills[skillIndex].Description = NewDescription;
                 newState.playerSkills[skillIndex].description = NewDescription;
            }
            if (updatedTier) {
                 newState.playerSkills[skillIndex].Tier = updatedTier;
            }
            if (NewName) {
                 newState.playerSkills[skillIndex].Name = NewName;
                 newState.playerSkills[skillIndex].name = NewName; // Backup cho UI
            }
        }
        return newState;
    }

    case 'FUSE_SKILL': {
        const { newSkill, consumedNames } = action.payload;
        
        // Chuẩn hóa danh sách tiêu thụ để so sánh không phân biệt hoa thường
        const consumedLower = consumedNames.map(n => n.toLowerCase());

        // SỬA LỖI REGEX (V11.8.1): Thêm \s* bên trong ngoặc để bắt cả những trường hợp AI viết dư khoảng trắng
        // VD: "( Cấp 1 )" hay "(Level 2 )" giờ đây sẽ bị xóa sạch gọn gàng.
        const getBaseName = (name) => name.replace(/\s*\(?\s*(Cấp|Level|Tier|Rank|Hạng)\s*\d+\s*\)?/iu, '').trim().toLowerCase();
        const newSkillBase = getBaseName(newSkill.Name);

        newState.playerSkills = newState.playerSkills.filter(skill => {
            const currentName = skill.Name || skill.name || '';
            const currentNameLower = currentName.toLowerCase();

            // 1. Xóa nếu nằm trong danh sách Consumed (Nguyên liệu)
            if (consumedLower.includes(currentNameLower)) return false;

            // 2. (MỚI) Tự động xóa phiên bản cũ của chính kỹ năng này
            // Nếu tên gốc giống nhau (ví dụ nâng từ Cấp 1 lên Cấp 2), xóa cái cũ đi
            const currentSkillBase = getBaseName(currentName);
            if (newSkillBase === currentSkillBase && newSkillBase.length > 0) {
                return false; // Xóa phiên bản cũ
            }

            return true; // Giữ lại các kỹ năng khác
        });

        newState.playerSkills.push(newSkill);
        return newState;
    }

    // === QUẢN LÝ TƯƠNG TÁC (Nhiệm vụ, Tình cảm) ===
    case 'SET_RELATIONSHIP': {
        const { NPC, Emotion, Reason, Mode } = action.payload;
        // Đảm bảo Level và Emotion luôn là string dù AI gửi số nguyên (VD: Level='90')
        const Level = String(action.payload.Level ?? '');
        const EmotionStr = String(Emotion ?? '');
        if (NPC.toLowerCase() === (action.characterName || '').toLowerCase()) return state; // Bỏ qua nếu AI tự set tình cảm với player

        const newEmotionState = { 
            emotion: EmotionStr, 
            level: Level, 
            reason: Reason || '', 
            timestamp: Date.now(),
            category: categorizeEmotion(EmotionStr) // V11.5: Phân loại: positive, negative, neutral
        };
        const relationshipKey = Object.keys(newState.relationships).find(k => k.toLowerCase() === NPC.toLowerCase()) || NPC;

        if (Mode && String(Mode).toLowerCase() === 'replace') {
            newState.relationships[relationshipKey] = [newEmotionState];
            return newState;
        }

        if (!newState.relationships[relationshipKey]) newState.relationships[relationshipKey] = [];
        let currentEmotions = [...newState.relationships[relationshipKey]];
        
        // Nếu yêu cầu XÓA cảm xúc (Level chứa chữ "không còn")
        if (Level.toLowerCase().includes("không còn")) {
            currentEmotions = currentEmotions.filter(e => e.emotion !== Emotion);
            newState.relationships[relationshipKey] = currentEmotions;
            if (currentEmotions.length === 0) delete newState.relationships[relationshipKey];
            return newState;
        }

        // --- BẮT ĐẦU LOGIC "GỘP/GHI ĐÈ CẢM XÚC" (SMART MERGE V11.5) ---
        
        // 1. Tìm xem cảm xúc này đã tồn tại chưa (khớp chính xác tên)
        const exactMatchIndex = currentEmotions.findIndex(e => e.emotion === EmotionStr);
        
        if (exactMatchIndex > -1) {
            // Đã có -> Cập nhật mức độ và lý do mới nhất
            currentEmotions[exactMatchIndex] = newEmotionState;
        } else {
            // 2. Nếu chưa có chính xác tên, tìm xem có cảm xúc nào cùng "Nhóm/Trục" không
            const sameCategoryIndex = currentEmotions.findIndex(e => e.category === newEmotionState.category);
            
            if (sameCategoryIndex > -1 && newEmotionState.category !== 'neutral') {
                // Thay thế cảm xúc cũ cùng loại bằng cảm xúc mới
                currentEmotions[sameCategoryIndex] = newEmotionState;
            } else {
                // 3. Nếu là cảm xúc hoàn toàn mới -> Thêm vào
                currentEmotions.push(newEmotionState);
            }
        }

        // --- CẮT TỈA (TRIM) ---
        // Đảm bảo không bao giờ vượt quá 3 dòng cảm xúc cho 1 NPC
        if (currentEmotions.length > 3) {
             // Sắp xếp theo thời gian: Mới nhất lên đầu
             currentEmotions.sort((a, b) => b.timestamp - a.timestamp);
             // Lấy 3 cái mới nhất
             currentEmotions = currentEmotions.slice(0, 3); 
        }

        newState.relationships[relationshipKey] = currentEmotions;

        if (newState.relationships[relationshipKey].length === 0) {
            delete newState.relationships[relationshipKey];
        }
        return newState;
    }

    // (MỚI - BƯỚC 1 MẠNG LƯỚI): Quản lý tình cảm chéo NPC ↔ NPC
    case 'SET_NPC_RELATIONSHIP': {
        const { SubjectNPC, TargetNPC, Reason } = action.payload;
        // Đảm bảo Level và Emotion luôn là string dù AI gửi số nguyên
        const Emotion = String(action.payload.Emotion ?? '');
        const Level = String(action.payload.Level ?? '');
        if (!newState.npcRelationships) newState.npcRelationships = {};

        // Tìm key chuẩn của Chủ thể và Đối tượng (tránh phân biệt hoa thường)
        const subjectKey = Object.keys(newState.npcRelationships).find(k => k.toLowerCase() === SubjectNPC.toLowerCase()) || SubjectNPC;
        if (!newState.npcRelationships[subjectKey]) newState.npcRelationships[subjectKey] = {};

        const targetKey = Object.keys(newState.npcRelationships[subjectKey]).find(k => k.toLowerCase() === TargetNPC.toLowerCase()) || TargetNPC;

        const newEmotionState = { 
            emotion: Emotion, level: Level, reason: Reason || '', 
            timestamp: Date.now(), category: categorizeEmotion(Emotion)
        };

        if (!newState.npcRelationships[subjectKey][targetKey]) newState.npcRelationships[subjectKey][targetKey] = [];
        let currentEmotions = [...newState.npcRelationships[subjectKey][targetKey]];

        // Nếu yêu cầu XÓA cảm xúc
        if (Level.toLowerCase().includes("không còn")) {
            currentEmotions = currentEmotions.filter(e => e.emotion !== Emotion);
        } else {
            // Ghi đè thông minh (Smart Merge)
            const exactMatchIndex = currentEmotions.findIndex(e => e.emotion === Emotion);
            if (exactMatchIndex > -1) {
                currentEmotions[exactMatchIndex] = newEmotionState;
            } else {
                const sameCategoryIndex = currentEmotions.findIndex(e => e.category === newEmotionState.category);
                if (sameCategoryIndex > -1 && newEmotionState.category !== 'neutral') {
                    currentEmotions[sameCategoryIndex] = newEmotionState;
                } else {
                    currentEmotions.push(newEmotionState);
                }
            }
        }

        // NPC-NPC chỉ lưu tối đa 2 cảm xúc để tiết kiệm bộ nhớ
        if (currentEmotions.length > 2) {
             currentEmotions.sort((a, b) => b.timestamp - a.timestamp);
             currentEmotions = currentEmotions.slice(0, 2); 
        }

        if (currentEmotions.length === 0) {
            delete newState.npcRelationships[subjectKey][targetKey];
            // Xóa luôn subject nếu không còn quan hệ nào
            if (Object.keys(newState.npcRelationships[subjectKey]).length === 0) {
                delete newState.npcRelationships[subjectKey];
            }
        } else {
            newState.npcRelationships[subjectKey][targetKey] = currentEmotions;
        }
        return newState;
    }

    // (MỚI V10.0.13) Sửa lỗi "dead code" cho hàm handleRemoveSpecificEmotion
    case 'REMOVE_SPECIFIC_EMOTION': {
        const { npcName, emotionToRemove } = action.payload;
        const relationshipKey = Object.keys(newState.relationships).find(k => k.toLowerCase() === npcName.toLowerCase()) || npcName;
        
        if (newState.relationships[relationshipKey]) {
            newState.relationships[relationshipKey] = newState.relationships[relationshipKey].filter(
                emo => !(emo.emotion === emotionToRemove.emotion && emo.level === emotionToRemove.level)
            );
            if (newState.relationships[relationshipKey].length === 0) {
                delete newState.relationships[relationshipKey];
            }
        }
        return newState;
    }

    // === QUẢN LÝ THẾ GIỚI (Sự kiện, Thời gian) ===
    case 'UPDATE_WORLD_EVENT': {
    const eventData = action.payload;
    const enrichedData = {
        macroOutcome: '',
        microOutcome: '',
        ...eventData
    };

    // Nếu AI dùng outcome cũ (chưa phân tách), map vào macroOutcome
    if (!enrichedData.macroOutcome && !enrichedData.microOutcome && enrichedData.outcome) {
        enrichedData.macroOutcome = enrichedData.outcome;
    }

    // Auto-parse deadline từ status "Còn X ngày/giờ" → tạo duration + addedTime
    // Để ADVANCE_TIME tự cập nhật đếm ngược sau mỗi lượt
    if (!enrichedData.duration && enrichedData.status) {
        const m = enrichedData.status.match(/Còn\s+(\d+(?:\.\d+)?)\s*(ngày|giờ|phút)/i);
        if (m) {
            const val = parseFloat(m[1]);
            const unitVi = m[2].toLowerCase();
            const unitEn = unitVi === 'ngày' ? 'days' : unitVi === 'giờ' ? 'hours' : 'minutes';
            enrichedData.duration = `${val} ${unitEn}`;
            if (!enrichedData.addedTime) enrichedData.addedTime = new Date().toISOString();
        }
    }

    // Normalize tên để tránh trùng lặp do khác hoa/thường hoặc dấu tiếng Việt
    const normEventName = (s) => {
        if (!s) return '';
        return s.toLowerCase().trim()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/['"«»""]/g, '') // bỏ dấu nháy
            .replace(/[^a-z0-9\s]/g, ' ') // bỏ ký tự đặc biệt
            .replace(/\s+/g, ' ').trim();
    };
    // Chuẩn hóa status: nếu AI lỡ viết đếm ngược vào status thì tự parse ra deadline_days
    const enrichedWithCleanStatus = { ...enrichedData };
    if (enrichedWithCleanStatus.status) {
        const s = enrichedWithCleanStatus.status.trim();
        // Detect "Còn X ngày", "Còn X giờ", "Đếm ngược X ngày"
        const daysMatch = s.match(/(Còn|Đếm ngược|còn|đếm ngược)\s+(\d+(?:\.\d+)?)\s*(ngày|days)/i);
        const hoursMatch = s.match(/(Còn|còn)\s+(\d+(?:\.\d+)?)\s*(giờ|hours)/i);
        if (daysMatch) {
            if (!enrichedWithCleanStatus.deadline_days) enrichedWithCleanStatus.deadline_days = daysMatch[2];
            enrichedWithCleanStatus.status = 'Đang diễn ra';
        } else if (hoursMatch) {
            if (!enrichedWithCleanStatus.deadline_days) enrichedWithCleanStatus.deadline_days = String(parseFloat(hoursMatch[2]) / 24);
            enrichedWithCleanStatus.status = 'Đang diễn ra';
        }
        // Chuẩn hóa các từ tiếng Anh còn sót
        const statusMap = { 'ongoing': 'Đang diễn ra', 'resolved': 'Đã kết thúc', 'escalating': 'Đang leo thang',
            'escalated': 'Leo thang', 'suppressed': 'Bị dập tắt', 'active': 'Đang diễn ra',
            'completed': 'Đã kết thúc', 'failed': 'Thất bại', 'critical': 'Nguy cấp',
            'pending': 'Đang chờ', 'dormant': 'Ngủ yên', 'rising': 'Đang trỗi dậy' };
        const mapped = statusMap[enrichedWithCleanStatus.status?.toLowerCase()?.trim()];
        if (mapped) enrichedWithCleanStatus.status = mapped;
        // Viết hoa chữ đầu
        if (enrichedWithCleanStatus.status) {
            enrichedWithCleanStatus.status = enrichedWithCleanStatus.status.charAt(0).toUpperCase() + enrichedWithCleanStatus.status.slice(1);
        }
    }

    const eventIndex = newState.worldEvents.findIndex(e => normEventName(e.event_name) === normEventName(enrichedWithCleanStatus.event_name));
    if (eventIndex > -1) {
        newState.worldEvents[eventIndex] = { ...newState.worldEvents[eventIndex], ...enrichedWithCleanStatus };
    } else {
        newState.worldEvents.push({ id: crypto.randomUUID(), addedTime: new Date().toISOString(), ...enrichedWithCleanStatus });
    }
    return newState;
}

    case 'DELETE_WORLD_EVENT': {
        // (FIX LỖ HỔNG 1) Khai báo lệnh xóa sự kiện thế giới
        const eventIdToDelete = action.payload;
        newState.worldEvents = newState.worldEvents.filter(e => e.id !== eventIdToDelete);
        return newState;
    }

    // --- (MỚI V18.8.0) HÀM GỘP BIÊN NIÊN SỬ THẾ GIỚI ---
    case 'SUMMARIZE_WORLD_EVENTS': {
        // Thay thế toàn bộ mảng sự kiện cũ bằng 1 mảng mới đã tóm tắt
        newState.worldEvents = action.payload;
        return newState;
    }

    // --- TICK_WORLD_EVENTS: Gọi sau mỗi lượt chơi để giảm deadline và tăng closedTurns ---
    case 'TICK_WORLD_EVENTS': {
        // action.payload = { elapsedDays: number } — số ngày game đã trôi qua trong lượt này (default 0 nếu không có TIME_PASSES)
        const elapsedDays = (action.payload && action.payload.elapsedDays) ? parseFloat(action.payload.elapsedDays) : 0;
        if (!newState.worldEvents || newState.worldEvents.length === 0) return newState;

        // Normalize tên để check trùng
        const normName = (s) => !s ? '' : s.toLowerCase().trim()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd').replace(/\s+/g, ' ');

        // 1. Dedup: gộp những event trùng tên (chỉ giữ cái mới nhất, merge outcome)
        const seen = new Map();
        newState.worldEvents.forEach(ev => {
            const key = normName(ev.event_name);
            if (!key) return;
            if (seen.has(key)) {
                const existing = seen.get(key);
                // Giữ cái mới hơn (addedTime lớn hơn) làm base, gộp outcome
                const existingTime = new Date(existing.addedTime || 0).getTime();
                const newTime = new Date(ev.addedTime || 0).getTime();
                const base = newTime >= existingTime ? ev : existing;
                const other = newTime >= existingTime ? existing : ev;
                // Merge macroOutcome nếu khác nhau
                let mergedMacro = base.macroOutcome || base.outcome || '';
                const otherMacro = other.macroOutcome || other.outcome || '';
                if (otherMacro && !mergedMacro.includes(otherMacro)) {
                    mergedMacro = mergedMacro ? `${mergedMacro} / ${otherMacro}` : otherMacro;
                }
                // Ưu tiên deadline_days nhỏ hơn (sự kiện khẩn cấp hơn)
                let mergedDeadline = base.deadline_days;
                if (other.deadline_days != null && (mergedDeadline == null || parseFloat(other.deadline_days) < parseFloat(mergedDeadline))) {
                    mergedDeadline = other.deadline_days;
                }
                seen.set(key, { ...base, id: existing.id, macroOutcome: mergedMacro, deadline_days: mergedDeadline });
            } else {
                seen.set(key, { ...ev });
            }
        });
        let deduped = Array.from(seen.values());

        // 2. Tick deadline_days: giảm theo số ngày đã trôi qua trong lượt
        // Nếu không có TIME_PASSES (elapsedDays=0), mỗi lượt vẫn giảm 0 — deadline giữ nguyên
        // Nhưng closedTurns cho các event "Đã kết thúc" vẫn được tăng
        deduped = deduped.map(ev => {
            const statusLower = (ev.status || '').toLowerCase();
            const isEnded = ['đã kết thúc', 'hoàn thành', 'thất bại', 'bị dập tắt', 'resolved', 'completed'].some(s => statusLower.includes(s));

            // Tăng closedTurns cho sự kiện đã kết thúc
            if (isEnded) {
                return { ...ev, closedTurns: (ev.closedTurns || 0) + 1 };
            }

            // Giảm deadline_days nếu có và elapsedDays > 0
            if (ev.deadline_days != null && elapsedDays > 0) {
                const remaining = Math.max(0, parseFloat(ev.deadline_days) - elapsedDays);
                if (remaining <= 0) {
                    // Deadline đã đến — tự động đánh dấu kết thúc
                    return {
                        ...ev,
                        deadline_days: 0,
                        status: 'Đã kết thúc',
                        closedTurns: 0,
                        macroOutcome: (ev.macroOutcome || '') + (ev.macroOutcome ? ' (Hạn chót đã đến.)' : 'Hạn chót đã đến.')
                    };
                }
                return { ...ev, deadline_days: parseFloat(remaining.toFixed(4)) };
            }

            return ev;
        });

        // 3. Xóa sự kiện "Đã kết thúc" đã tồn tại >= 3 lượt
        deduped = deduped.filter(ev => {
            const statusLower = (ev.status || '').toLowerCase();
            const isEnded = ['đã kết thúc', 'hoàn thành', 'thất bại', 'bị dập tắt', 'resolved', 'completed'].some(s => statusLower.includes(s));
            if (isEnded && (ev.closedTurns || 0) >= 3) return false;
            return true;
        });

        newState.worldEvents = deduped;
        return newState;
    }
    case 'SET_WORLD_TIME': {
        newState.worldTime = action.payload;
        return newState;
    }
    case 'ADVANCE_TIME': {
    const { duration, unit, description } = action.payload;
    // SỬA LỖI (V11.8.2): Fix lỗi Time Travel (Date của JS hiểu nhầm năm 1 thành 1901)
    const currentTime = new Date();
    currentTime.setFullYear(newState.worldTime.year, newState.worldTime.month - 1, newState.worldTime.day);
    currentTime.setHours(newState.worldTime.hour, newState.worldTime.minute, 0, 0);
    
    let timeAdded = false;
    
    // (SỬA LỖI V11.4.0) Kết hợp duration và unit để fuzzy parse
    const durationStr = `${duration || ''} ${unit || ''}`.trim();
    const msToAdd = parseDurationToMs(durationStr);
    
    if (!isNaN(msToAdd) && msToAdd > 0) {
        currentTime.setTime(currentTime.getTime() + msToAdd);
        timeAdded = true;
    }

    // Fallback mô tả chung chung nếu parse số thất bại
    if (!timeAdded && description) {
        const desc = description.toLowerCase();
        if (desc.includes('sáng hôm sau')) { currentTime.setDate(currentTime.getDate() + 1); currentTime.setHours(8, 0, 0, 0); }
        else if (desc.includes('trưa')) { currentTime.setHours(12, 0, 0, 0); }
        else if (desc.includes('chiều')) { currentTime.setHours(15, 0, 0, 0); }
        else if (desc.includes('tối') || desc.includes('đêm')) { currentTime.setHours(19, 0, 0, 0); }
        else if (desc.includes('ngày')) { currentTime.setDate(currentTime.getDate() + 1); }
        else if (desc.includes('tháng')) { currentTime.setMonth(currentTime.getMonth() + 1); }
    }
    
    // (FIX V11.11.1) - SIÊU BÃO QUÉT RÁC (Dọn dẹp toàn bản đồ)
    const newTimeMs = currentTime.getTime();

    // Hàm helper lọc trạng thái chung — ưu tiên remainingMs (tick-based), fallback sang addedTime (abstime)
    const filterExpiredStatuses = (statusesArray) => {
        if (!statusesArray || !Array.isArray(statusesArray)) return [];
        return statusesArray.filter(status => {
            if (!status.duration) return true; // Vĩnh viễn — giữ
            const durationMs = parseDurationToMs(status.duration);
            if (isNaN(durationMs)) return true; // "vô hạn" → NaN → giữ

            // Ưu tiên remainingMs nếu đã được tick (chính xác hơn)
            if (status.remainingMs != null) {
                return status.remainingMs > msToAdd; // Còn sống nếu thời gian còn lại > thời gian vừa trôi
            }

            // Fallback: dùng addedTime (abstime)
            if (!status.addedTime) return true;
            const addedTimeMs = new Date(status.addedTime).getTime();
            if (isNaN(addedTimeMs)) return true;
            const expiryTimeMs = addedTimeMs + durationMs;
            return newTimeMs < expiryTimeMs;
        }).map(status => {
            // Giảm remainingMs nếu có thời gian trôi qua
            if (status.remainingMs != null && msToAdd > 0) {
                const newRem = status.remainingMs - msToAdd;
                return newRem <= 0 ? null : { ...status, remainingMs: newRem };
            }
            return status;
        }).filter(Boolean);
    };

    // 1. Quét sạch rác trên Người Chơi
    newState.playerStatus = filterExpiredStatuses(newState.playerStatus);

    // 2. Quét sạch rác trên TOÀN BỘ NPC
    if (newState.npcs) {
        newState.npcs = newState.npcs.map(npc => ({
            ...npc,
            statuses: filterExpiredStatuses(npc.statuses)
        }));
    }

    // (MỚI) Cập nhật thời gian còn lại cho world events
    if (newState.worldEvents && newState.worldEvents.length) {
        newState.worldEvents = newState.worldEvents.map(event => {
            if (event.duration && event.addedTime) {
                const addedTimeMs = new Date(event.addedTime).getTime();
                let durationMs = parseDurationToMs(event.duration);
                const maxDays = 365;
                const maxMs = maxDays * 24 * 60 * 60 * 1000;
                if (durationMs > maxMs) durationMs = maxMs;
                
                const expiryTimeMs = addedTimeMs + durationMs;
                if (newTimeMs >= expiryTimeMs) {
                    return {
                        ...event,
                        status: 'Đã kết thúc',
                        macroOutcome: (event.macroOutcome || '') + (event.macroOutcome ? ' (Sự kiện đã kết thúc)' : 'Sự kiện đã kết thúc')
                    };
                } else {
                    const remainingMs = expiryTimeMs - newTimeMs;
                    let remainingDays = Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
                    // Giới hạn tối đa 365 ngày để tránh số lộn xộn
                    if (remainingDays > 365) remainingDays = 365;
                    let newStatus = `Còn ${remainingDays} ngày`;
                    const unitMatch = event.duration.match(/\b(day|hour|minute)s?\b/i);
                    const unitStr = unitMatch ? unitMatch[0].toLowerCase() : 'day';
                    if (unitStr === 'hour') {
                        const remainingHours = Math.ceil(remainingMs / (1000 * 60 * 60));
                        newStatus = `Còn ${remainingHours} giờ`;
                    } else if (unitStr === 'minute') {
                        const remainingMinutes = Math.ceil(remainingMs / (1000 * 60));
                        newStatus = `Còn ${remainingMinutes} phút`;
                    }
                    return { ...event, status: newStatus, remainingDays };
                }
            }
            return event;
        });
    }

    // (KẾT THÚC FIX V11.11.1)

    newState.worldTime = {
        year: currentTime.getFullYear(), month: currentTime.getMonth() + 1, day: currentTime.getDate(),
        hour: currentTime.getHours(), minute: currentTime.getMinutes(),
    };
    return newState;
}
    
    // === QUẢN LÝ LUẬT TẠM THỜI (Cho Modal) ===
    case 'ADD_WORLD_KNOWLEDGE':
        newState.worldKnowledge.push({ id: crypto.randomUUID(), content: '', enabled: true });
        return newState;
    case 'UPDATE_WORLD_KNOWLEDGE':
        newState.worldKnowledge = newState.worldKnowledge.map(rule => 
            rule.id === action.payload.id ? { ...rule, content: action.payload.content } : rule
        );
        return newState;
    case 'TOGGLE_WORLD_KNOWLEDGE':
        newState.worldKnowledge = newState.worldKnowledge.map(rule => 
            rule.id === action.payload.id ? { ...rule, enabled: !rule.enabled } : rule
        );
        return newState;
    case 'DELETE_WORLD_KNOWLEDGE':
        newState.worldKnowledge = newState.worldKnowledge.filter(rule => rule.id !== action.payload.id);
        return newState;

    // (THÊM MỚI v9.0.3) Action mới để tải luật từ tệp
    case 'ADD_SPECIFIC_WORLD_KNOWLEDGE_RULE': {
        // payload là một object rule hoàn chỉnh { id, content, enabled }
        newState.worldKnowledge.push(action.payload);
        return newState;
    }

    // (THÊM MỚI v10.0.10) Action mới để THAY THẾ luật từ tệp
    case 'SET_WORLD_KNOWLEDGE_FROM_FILE': {
        // payload là một mảng các object rule
        newState.worldKnowledge = action.payload;
        return newState;
    }

    // --- (MỚI 1.1) QUẢN LÝ TỪ ĐIỂN ĐA VŨ TRỤ ---
    case 'ADD_ENCYCLOPEDIA_ENTRY': {
        newState.encyclopedia.push({ id: crypto.randomUUID(), keys: '', content: '' });
        return newState;
    }
    case 'UPDATE_ENCYCLOPEDIA_ENTRY': {
        const { id, updates } = action.payload;
        newState.encyclopedia = newState.encyclopedia.map(entry => 
            entry.id === id ? { ...entry, ...updates } : entry
        );
        return newState;
    }
    case 'DELETE_ENCYCLOPEDIA_ENTRY': {
        newState.encyclopedia = newState.encyclopedia.filter(entry => entry.id !== action.payload.id);
        return newState;
    }
    case 'SET_ENCYCLOPEDIA_FROM_FILE': {
        newState.encyclopedia = action.payload;
        return newState;
    }
    case 'AUTO_ADD_ENCYCLOPEDIA': {
        const { Keyword, Content } = action.payload;
        const existingIndex = newState.encyclopedia.findIndex(e => e.keys.toLowerCase() === Keyword.toLowerCase());
        if (existingIndex > -1) {
            newState.encyclopedia[existingIndex].content = Content; // Cập nhật mô tả mới nhất
        } else {
            newState.encyclopedia.push({ id: crypto.randomUUID(), keys: Keyword, content: Content });
        }
        return newState;
    }
    // ------------------------------------------

    default:
      return state;
  }
}
// --- (KẾT THÚC V9.0.0) Knowledge Base Reducer ---


// --- UI Component Definitions ---

const InitialScreen = (props) => {
    const fileInputRef = React.useRef(null);
    const handleFileLoadClick = () => {
        fileInputRef.current.click();
    };
    return (
    <div className="relative flex flex-col items-center justify-center min-h-screen overflow-hidden bg-[#0B0F19] p-4">
      {/* HÌNH NỀN ANIME FANTASY (Link siêu ổn định, không bị đen màn hình) */}
      <div className="absolute inset-0 z-0 overflow-hidden bg-[#05060A]">
        {/* Lớp chớp sấm sét toàn màn hình */}
        <div className="lightning-flash"></div>
        
        {/* HỆ THỐNG TIA SÉT ĐA TẦNG (THIÊN TAI BÃO BÙNG) */}
        <div className="absolute inset-0 pointer-events-none z-[6]">
            {/* Tia sét chính bên trái */}
            <div className="lightning-bolt-container absolute top-[-5%] left-[10%] w-48 h-[120vh]">
                <svg viewBox="0 0 100 200" className="lightning-bolt w-full h-full text-yellow-50 fill-none stroke-current stroke-[1.5] filter drop-shadow-[0_0_20px_rgba(251,191,36,1)]">
                    <path d="M70 0 L40 30 L60 25 L20 70 L50 65 L10 130 L40 120 L0 200" />
                    <path d="M40 30 L20 45" className="opacity-70 stroke-[1]" />
                    <path d="M20 70 L35 85" className="opacity-60 stroke-[1]" />
                </svg>
            </div>

            {/* Tia sét phụ bên phải - Đánh trễ hơn */}
            <div className="lightning-bolt-container absolute top-[-10%] right-[15%] w-40 h-[110vh] transform scale-x-[-1]" style={{ animationDelay: '0.2s' }}>
                <svg viewBox="0 0 100 200" className="lightning-bolt w-full h-full text-yellow-100 fill-none stroke-current stroke-[1.2] filter drop-shadow-[0_0_25px_rgba(251,191,36,0.8)]">
                    <path d="M60 0 L30 40 L50 35 L10 80 L40 75 L0 140 L30 130 L10 200" />
                    <path d="M30 40 L10 55" className="opacity-50 stroke-[0.8]" />
                </svg>
            </div>

            {/* Tia sét ở xa - Mờ và nhỏ hơn */}
            <div className="lightning-bolt-container absolute top-[0%] left-[45%] w-24 h-[80vh] opacity-40" style={{ animationDelay: '0.7s' }}>
                <svg viewBox="0 0 100 200" className="lightning-bolt w-full h-full text-white fill-none stroke-current stroke-[1] filter blur-[1px]">
                    <path d="M50 0 L30 50 L45 45 L10 100 L30 95 L0 180" />
                </svg>
            </div>

            {/* Tia sét cực mạnh xé dọc màn hình */}
            <div className="lightning-bolt-container absolute top-[-20%] right-[40%] w-64 h-[150vh] opacity-20" style={{ animationDelay: '1.1s' }}>
                 <svg viewBox="0 0 100 200" className="lightning-bolt w-full h-full text-yellow-200 fill-none stroke-current stroke-[2] filter blur-[2px]">
                    <path d="M80 0 L50 60 L70 55 L30 110 L60 105 L20 200" />
                </svg>
            </div>
        </div>

        {/* Hệ thống Mưa Rào Theo Nhịp */}
        <div className="rain-container absolute inset-0 pointer-events-none z-20">
            <div className="rain-layer-heavy">
                <div className="rain-drop w-[3px] h-48 left-[10%]" style={{ animation: 'drop 0.4s linear infinite' }}></div>
                <div className="rain-drop w-[3.5px] h-60 left-[25%]" style={{ animation: 'drop 0.45s linear infinite 0.1s' }}></div>
                <div className="rain-drop w-[3px] h-40 left-[45%]" style={{ animation: 'drop 0.38s linear infinite 0.3s' }}></div>
                <div className="rain-drop w-[4px] h-70 left-[65%]" style={{ animation: 'drop 0.42s linear infinite 0.2s' }}></div>
                <div className="rain-drop w-[3px] h-50 left-[85%]" style={{ animation: 'drop 0.4s linear infinite 0.4s' }}></div>
                <div className="rain-drop w-[4px] h-65 left-[95%]" style={{ animation: 'drop 0.35s linear infinite 0.15s' }}></div>
            </div>
            <div className="rain-layer-light">
                <div className="rain-drop w-[1.5px] h-25 left-[5%]" style={{ animation: 'drop 0.65s linear infinite 0.05s', opacity: 0.6 }}></div>
                <div className="rain-drop w-[1.5px] h-30 left-[20%]" style={{ animation: 'drop 0.7s linear infinite 0.25s', opacity: 0.4 }}></div>
                <div className="rain-drop w-[2px] h-20 left-[35%]" style={{ animation: 'drop 0.6s linear infinite 0.45s', opacity: 0.5 }}></div>
                <div className="rain-drop w-[1.5px] h-35 left-[55%]" style={{ animation: 'drop 0.75s linear infinite 0.1s', opacity: 0.4 }}></div>
                <div className="rain-drop w-[1.8px] h-28 left-[75%]" style={{ animation: 'drop 0.68s linear infinite 0.35s', opacity: 0.6 }}></div>
                <div className="rain-drop w-[1.5px] h-32 left-[90%]" style={{ animation: 'drop 0.72s linear infinite 0.5s', opacity: 0.3 }}></div>
            </div>
        </div>

        <div className="absolute inset-0 bg-gradient-to-t from-[#05060A] via-transparent to-transparent z-10"></div>
      </div>

      {/* Khung Giao Diện Chính */}
      <div className="z-10 w-full max-w-md bg-black/40 backdrop-blur-xl border border-white/10 p-8 rounded-[2rem] shadow-[0_0_50px_rgba(0,0,0,0.5)] flex flex-col items-center relative transition-transform duration-500 hover:scale-[1.02]">
        {/* Đèn Neon hắt bóng phía sau */}
        <div className="absolute top-0 w-32 h-32 bg-pink-600 rounded-full blur-[80px] opacity-40 -z-10"></div>
        <div className="absolute bottom-0 right-0 w-32 h-32 bg-cyan-600 rounded-full blur-[80px] opacity-30 -z-10"></div>

        <h1 className="text-4xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-br from-purple-400 via-pink-400 to-orange-400 mb-2 text-center drop-shadow-lg tracking-tight">
          A.I Simulator
        </h1>
        <p className="text-cyan-300/80 text-[11px] font-bold tracking-[0.4em] uppercase mb-10 text-center drop-shadow-sm">Đa Vũ Trụ • Anime</p>

        <div className="space-y-4 w-full">
          <button onClick={props.onStartNewGame} className="group relative w-full flex items-center justify-center bg-gradient-to-r from-pink-600/90 to-purple-600/90 hover:from-pink-500 hover:to-purple-500 text-white font-bold py-3.5 px-6 rounded-2xl shadow-[0_0_20px_rgba(219,39,119,0.3)] hover:shadow-[0_0_30px_rgba(219,39,119,0.5)] transition-all border border-pink-400/30 overflow-hidden">
            <span className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:animate-[shimmer_1.5s_infinite]"></span>
            <span className="mr-2 animate-pulse">🌀</span> Khai Mở Đa Vũ Trụ
          </button>

          <button onClick={() => props.setShowLoadGameModal(true)} disabled={props.savedGames.length === 0} className="w-full flex items-center justify-center bg-[#161B29]/80 hover:bg-[#1D2438] text-gray-200 font-semibold py-3 px-6 rounded-xl border border-white/5 hover:border-cyan-500/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
            <span className="mr-2">📁</span> Triệu Hồi Ký Ức ({props.savedGames.length})
          </button>

          <div className="grid grid-cols-2 gap-4">
            <button onClick={handleFileLoadClick} className="w-full flex items-center justify-center bg-[#161B29]/80 hover:bg-[#1D2438] text-gray-300 font-semibold py-3 px-2 rounded-xl border border-white/5 hover:border-blue-400/50 transition-all text-sm">
              <span className="mr-1.5">💾</span> Tải Tệp .json
            </button>
            <input type="file" ref={fileInputRef} onChange={props.handleLoadGameFromFile} accept=".json" className="hidden" />

            
          </div>

          
        </div>

        <div className="mt-8 flex items-center gap-2 bg-[#0B0F19]/50 px-4 py-1.5 rounded-full border border-white/5">
            <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.8)]"></div>
            <p className="text-xs text-sky-400 font-medium tracking-wide">Gemini AI Mặc Định</p>
        </div>
        {props.userId && <p className="mt-2 text-[10px] text-gray-400/80 uppercase tracking-widest font-bold drop-shadow-md">UID: {props.userId.substring(0, 8)}...</p>}
      </div>

      {/* --- CREDIT MỘNG PHỒN HOA (SIÊU SÁNG & RÕ RÀNG) --- */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 flex items-center gap-4 z-20 transition-all duration-500 hover:-translate-y-2 cursor-default group w-max">
          <span className="text-[12px] md:text-[14px] text-white tracking-[0.3em] uppercase font-black drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] group-hover:text-pink-300 transition-colors">Bản Mod Bởi</span>
          
          <div className="px-8 py-2.5 rounded-full bg-[#0B0F19]/80 border-2 border-fuchsia-500/80 backdrop-blur-xl shadow-[0_0_30px_rgba(219,39,119,0.8)] group-hover:shadow-[0_0_50px_rgba(219,39,119,1),inset_0_0_15px_rgba(219,39,119,0.4)] transition-all duration-500 flex items-center justify-center">
              {/* Sử dụng font Dancing Script (Thư pháp phương Tây) siêu to và phát sáng 100% */}
              <span className="text-4xl md:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-300 via-pink-200 to-cyan-200 filter drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]" style={{ fontFamily: "'Dancing Script', cursive", letterSpacing: '2px', padding: '0 4px' }}>
                  Mộng Phồn Hoa
              </span>
          </div>
      </div>
      {/* --------------------------- */}

      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Dancing+Script:wght@700&display=swap');
        
        /* Chớp nháy toàn cảnh - Tăng cường độ dồn dập */
        .lightning-flash {
            position: absolute;
            inset: 0;
            background-color: #fef3c7; 
            opacity: 0;
            z-index: 5;
            pointer-events: none;
            animation: lightning-flash-anim 1.5s infinite; 
        }

        /* Container chứa tia sét vật lý */
        .lightning-bolt-container {
            opacity: 0;
            animation: lightning-bolt-anim 1.5s infinite;
        }

        @keyframes lightning-flash-anim {
            0%, 84%, 100% { opacity: 0; }
            86% { opacity: 0.2; }
            88% { opacity: 0.1; }
            92% { opacity: 0.4; } /* Chớp mạnh hơn */
            94% { opacity: 0.05; }
            96% { opacity: 0.25; }
            98% { opacity: 0; }
        }

        @keyframes lightning-bolt-anim {
            0%, 87%, 100% { opacity: 0; transform: scaleY(0.8) skewX(0deg); }
            88% { opacity: 1; transform: scaleY(1.1) skewX(2deg); } /* Nháy 1 */
            89% { opacity: 0.2; }
            91% { opacity: 1; transform: scaleY(1) skewX(-2deg); }   /* Nháy 2 */
            92% { opacity: 0.4; }
            93% { opacity: 1; transform: scaleY(1.05) skewX(1deg); } /* Nháy 3 cực nhanh */
            95% { opacity: 0; }
        }

        .rain-drop {
            position: absolute;
            background: linear-gradient(to bottom, transparent, rgba(255, 255, 255, 0.95));
            top: -40%;
            pointer-events: none;
            box-shadow: 0 0 5px rgba(255, 255, 255, 0.4);
        }

        .rain-container {
            animation: rainIntensity 10s infinite ease-in-out;
        }

        @keyframes rainIntensity {
            0%, 20%, 80%, 100% { 
                opacity: 0.4; 
                transform: rotate(15deg) scale(1.1); 
            }
            40%, 60% { 
                opacity: 1; 
                transform: rotate(18deg) scale(1.3); 
            }
        }

        @keyframes drop {
            0% { transform: translateY(0); }
            100% { transform: translateY(140vh); }
        }
        
        @keyframes shimmer {
          100% { transform: translateX(100%); }
        }
      `}} />
    </div>
  );
}


const GameSetupScreen = ({ 
    goHome, gameSettings, handleInputChange, initializeGame, isLoading,
    handleFetchSuggestions, isFetchingSuggestions,
    handleGenerateBackstory, isGeneratingContent, handleGenerateDifficultyDescription, isGeneratingDifficultyDesc,
    addInitialWorldElement, removeInitialWorldElement, handleInitialElementChange, handleGenerateInitialElementDescription,
    isGeneratingInitialElementDesc, handleGenerateGoal, isGeneratingGoal,
    handleGenerateCharacterName, isGeneratingCharacterName, 
    handleGenerateInitialSkill, isGeneratingInitialSkill,
    handleSaveSetupToFile, handleLoadSetupFromFile,
    addCoreRule, updateCoreRule, deleteCoreRule,
    handleAutoGenerateSetup, isAutoGeneratingSetup // THÊM PROPS
}) => {
    const fileInputRef = useRef(null);
    const handleLoadClick = () => {
        fileInputRef.current.click();
    };
    const [quickIdea, setQuickIdea] = useState(''); // THÊM STATE CHO Ô NHẬP

    return (
    <div className="min-h-screen bg-gray-800 text-white p-4 md:p-6 flex flex-col items-center">
      <div className="w-full max-w-4xl bg-gray-700 p-6 md:p-8 rounded-xl shadow-2xl relative">
        <button onClick={goHome} className="absolute top-4 left-4 text-purple-400 hover:text-purple-300 text-sm flex items-center bg-gray-600 hover:bg-gray-500 p-2 rounded-lg shadow transition-colors">
            ↩️ Về Trang Chủ
        </button>
        <h2 className="text-3xl md:text-4xl font-bold text-purple-400 mb-8 text-center pt-10 sm:pt-0">Kiến Tạo Thế Giới Của Ngươi</h2>
        
        {/* --- KHỐI MA THUẬT: TỰ ĐỘNG KHỞI TẠO BỐI CẢNH --- */}
        <div className="bg-gradient-to-r from-indigo-900/40 to-purple-900/40 p-5 md:p-6 rounded-2xl border border-indigo-500/30 mb-8 shadow-[0_0_20px_rgba(99,102,241,0.15)] relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/20 rounded-full blur-[50px] pointer-events-none"></div>
            <h3 className="text-xl font-black text-indigo-300 mb-2 flex items-center gap-2">
                <span className="text-2xl animate-bounce">✨</span> Lười Biếng? Để AI Thiết Kế Giúp Bạn!
            </h3>
            <p className="text-sm text-indigo-200/80 mb-4 leading-relaxed">
                Chỉ cần ném vài từ khóa (VD: <i>Xuyên không thành ác nữ, Cyberpunk nuôi mèo, Harry potter phiên bản người Việt...</i>). AI sẽ tự động điền toàn bộ Bối cảnh, Nhân vật, Mục tiêu, Luật lệ và NPC cho bạn!
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
                <textarea value={quickIdea} onChange={(e) => setQuickIdea(e.target.value)} placeholder="Nhập ý tưởng điên rồ của bạn vào đây..." className="flex-grow p-3 bg-[#0B0F19]/60 border border-indigo-500/50 rounded-xl text-white text-sm focus:ring-indigo-500 focus:border-indigo-500 placeholder-gray-500" rows="2"/>
                <button onClick={() => handleAutoGenerateSetup(quickIdea)} disabled={isAutoGeneratingSetup || !quickIdea || false} className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold py-3 px-6 rounded-xl shadow-lg transition-all disabled:opacity-50 disabled:grayscale flex items-center justify-center min-w-[160px]">
                    {isAutoGeneratingSetup ? <><span className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin mr-2"></span> Đang tạo...</> : '🚀 Ma Thuật'}
                </button>
            </div>
            <div className="mt-4 border-t border-indigo-500/30 pt-4 flex items-center justify-center opacity-50">
                <span className="text-xs uppercase tracking-[0.2em] font-bold text-indigo-300">Hoặc tự điền thủ công bên dưới</span>
            </div>
        </div>
        {/* ------------------------------------------------ */}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 mb-6">
            <div className="space-y-6">
                <fieldset className="border border-gray-600 p-4 rounded-lg">
                    <legend className="text-xl font-semibold text-pink-400 px-2 flex items-center gap-2">
                        📜 Bối Cảnh Truyện
                    </legend>
                    <div className="mt-4 space-y-4">
                        <div>
                            <label htmlFor="theme" className="block text-lg font-medium text-gray-300 mb-1">Thể loại:</label>
                            <div className="flex items-center gap-2">
                                <input type="text" name="theme" id="theme" value={gameSettings.theme} onChange={handleInputChange} placeholder="VD: Tiên hiệp, Harry Potter..." className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-pink-500 focus:border-pink-500" />
                                <button onClick={() => handleFetchSuggestions('theme')} disabled={isFetchingSuggestions || false} className="p-3 bg-pink-600 hover:bg-pink-700 rounded-lg disabled:bg-gray-500" title="✨ Gợi ý Chủ đề">
                                    {isFetchingSuggestions ? <div className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin"></div> : '✨'}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label htmlFor="setting" className="block text-lg font-medium text-gray-300 mb-1">Thế Giới/Bối Cảnh Chi Tiết:</label>
                             <div className="flex items-center gap-2">
                                <input type="text" name="setting" id="setting" value={gameSettings.setting} onChange={handleInputChange} placeholder="VD: Đại Lục Phong Vân, Hogwarts..." className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-pink-500 focus:border-pink-500" />
                                <button onClick={() => handleFetchSuggestions('setting')} disabled={isFetchingSuggestions || false} className="p-3 bg-pink-600 hover:bg-pink-700 rounded-lg disabled:bg-gray-500" title="✨ Gợi ý Bối cảnh">
                                    {isFetchingSuggestions ? <div className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin"></div> : '✨'}
                                </button>
                            </div>
                        </div>

                        {/* --- (MỚI) KHỐI GIAO DIỆN CHẾ ĐỘ ĐỒNG NHÂN --- */}
                        <div className="mt-4 bg-indigo-900/20 p-3 rounded-lg border border-indigo-500/30">
                            <div className="flex items-center">
                                <input type="checkbox" name="isFanfiction" id="isFanfiction" checked={gameSettings.isFanfiction} onChange={handleInputChange} className="h-5 w-5 text-indigo-500 bg-gray-600 border-gray-500 rounded focus:ring-indigo-600 focus:ring-offset-gray-800" />
                                <label htmlFor="isFanfiction" className="ml-2 text-[15px] font-bold text-indigo-300 uppercase tracking-wide">📚 Bật Chế Độ Đồng Nhân (Fanfic)</label>
                            </div>
                            
                            {gameSettings.isFanfiction && (
                                <div className="mt-3 pl-7 border-l-2 border-indigo-500/50 animate-[fadeIn_0.3s_ease-out]">
                                    <label htmlFor="fanfictionIP" className="block text-sm font-medium text-gray-300 mb-1">Tên Tác Phẩm Gốc (Anime/Truyện):</label>
                                    <input type="text" name="fanfictionIP" id="fanfictionIP" value={gameSettings.fanfictionIP} onChange={handleInputChange} placeholder="VD: Naruto, Harry Potter, Doraemon..." className="w-full p-2.5 bg-gray-800 border border-indigo-500/50 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 text-sm shadow-inner" />
                                    <p className="text-[11px] text-gray-400 mt-1.5 italic leading-tight">Khi kích hoạt, AI sẽ tải dữ liệu sức mạnh gốc, giữ nguyên tính cách nhân vật (Canon) và cho phép bạn tận dụng việc biết trước cốt truyện.</p>
                                </div>
                            )}
                        </div>
                        {/* --- KẾT THÚC KHỐI ĐỒNG NHÂN --- */}

                        {/* --- KHỐI GIAO DIỆN CHỌN VĂN PHONG KỂ CHUYỆN --- */}
                        <div className="mt-4">
                            <label htmlFor="narratorStyle" className="block text-lg font-medium text-gray-300 mb-1">Văn Phong Kể Chuyện:</label>
                            <select name="narratorStyle" id="narratorStyle" value={gameSettings.narratorStyle} onChange={handleInputChange} className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-pink-500 focus:border-pink-500">
                                <option value="Mặc định (Tùy AI)">Mặc định (Tùy AI)</option>
                                <option value="Kiếm Hiệp / Cổ Đại">Kiếm Hiệp / Cổ Đại</option>
                                <option value="Đông Phương Huyền Huyễn">Đông Phương Huyền Huyễn (Tiên Hiệp)</option>
                                <option value="Tây Phương Kỳ Huyễn (Fantasy)">Tây Phương Kỳ Huyễn (Fantasy)</option>
                                <option value="Lịch Sử Quân Sự">Lịch Sử Quân Sự</option>
                                <option value="Đô Thị Hiện Đại">Đô Thị Hiện Đại</option>
                            </select>
                        </div>

                        {/* --- KHỐI UI CHUỖI THUẦN THỤC KỸ NĂNG --- */}
                        <div className="mt-4 pl-7 border-l-2 border-pink-500/50">
                            <label htmlFor="skillMasteryLevels" className="block text-[13px] font-bold text-pink-300 mb-1.5 uppercase tracking-wide">Thang Độ Thuần Thục (9 Cấp):</label>
                            <textarea 
                                name="skillMasteryLevels" 
                                id="skillMasteryLevels" 
                                value={gameSettings.skillMasteryLevels} 
                                onChange={handleInputChange} 
                                rows="2" 
                                className="w-full p-2.5 bg-[#161B29] border border-pink-500/50 rounded-lg focus:ring-pink-500 focus:border-pink-500 text-sm shadow-inner text-pink-200" 
                            />
                            <p className="text-[11px] text-gray-400 mt-1.5 italic leading-relaxed">
                                AI sẽ bám sát thang đo này. Khi max cấp {'->'} Bắt buộc lột xác lên Bậc mới (Cơ bản {'->'} Sơ Cấp {'->'} Trung Cấp...). Bạn có thể tự gõ hệ thống rank riêng (F {'->'} E {'->'} D...).
                            </p>
                        </div>

                    </div>
                </fieldset>
                <fieldset className="border border-gray-600 p-4 rounded-lg">
                    <legend className="text-xl font-semibold text-teal-400 px-2">🎲 Độ Khó & Nội Dung</legend>
                    <div className="mt-2 space-y-4">
                        <div>
                            <label htmlFor="difficulty" className="block text-lg font-medium text-gray-300 mb-1">Chọn Độ Khó:</label>
                            <select name="difficulty" id="difficulty" value={gameSettings.difficulty} onChange={handleInputChange} className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-teal-500 focus:border-teal-500 font-bold">
                                <option value="Dễ">🟢 Dễ - Dành cho người mới</option>
                                <option value="Thường">🟡 Thường - Cân bằng, chân thực</option>
                                <option value="Khó">🟠 Khó - Thử thách cao, cày cuốc chậm</option>
                                <option value="Ác Mộng">🔴 Ác Mộng - Cực kỳ tàn khốc</option>
                                <option value="Địa Ngục">💀 ĐỊA NGỤC - Hành xác, tuyệt vọng</option>
                                <option value="Tuỳ Chỉnh AI">⚙️ Tuỳ Chỉnh AI - Tự thiết lập quy tắc</option>
                            </select>
                        </div>
                        
                        {/* LUÔN HIỂN THỊ MÔ TẢ ĐỂ NGƯỜI CHƠI VÀ AI CÙNG THẤY RÕ LUẬT */}
                        <div className="bg-teal-900/10 p-3 border border-teal-500/20 rounded-lg shadow-inner">
                            <label htmlFor="difficultyDescription" className="block text-sm font-bold text-teal-300 mb-1.5 uppercase tracking-wide">Quy Tắc Ràng Buộc AI (Luật Thép):</label>
                            <div className="flex items-start gap-2">
                                <textarea 
                                    name="difficultyDescription" 
                                    id="difficultyDescription" 
                                    value={gameSettings.difficultyDescription} 
                                    onChange={handleInputChange} 
                                    rows="4" 
                                    disabled={gameSettings.difficulty !== "Tuỳ Chỉnh AI"}
                                    placeholder="AI sẽ mô tả độ khó ở đây..." 
                                    className={`w-full p-3 bg-gray-800 border rounded-lg text-sm leading-relaxed ${gameSettings.difficulty === "Tuỳ Chỉnh AI" ? 'border-teal-500 focus:ring-teal-500 text-white' : 'border-gray-600 text-teal-100/70 cursor-not-allowed opacity-90'}`} 
                                />
                                {gameSettings.difficulty === "Tuỳ Chỉnh AI" && (
                                    <button onClick={handleGenerateDifficultyDescription} disabled={isGeneratingDifficultyDesc || false} className="p-3 bg-teal-600 hover:bg-teal-700 rounded-lg disabled:bg-gray-500 self-stretch flex items-center justify-center" title="✨ AI Tạo Mô Tả Độ Khó">
                                        {isGeneratingDifficultyDesc ? <div className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin"></div> : '✨'}
                                    </button>
                                )}
                            </div>
                        </div>



                    </div>
                </fieldset>

                {/* --- BẮT ĐẦU CHẾ ĐỘ KIỂM KÊ (VIDEO REACTION) --- */}
                <div className="mt-4 bg-amber-900/20 p-3.5 rounded-xl border border-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.15)] relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/10 rounded-full blur-[30px] pointer-events-none"></div>
                    <div className="flex items-center relative z-10">
                        <input 
                            type="checkbox" 
                            name="isReactionMode" 
                            id="isReactionMode" 
                            checked={gameSettings.isReactionMode} 
                            onChange={handleInputChange} 
                            className="h-5 w-5 text-amber-500 bg-gray-800 border-amber-500/50 rounded focus:ring-amber-500 focus:ring-offset-gray-800 cursor-pointer" 
                        />
                        <label htmlFor="isReactionMode" className="ml-3 text-[14px] font-black text-amber-400 uppercase tracking-wide drop-shadow-md cursor-pointer">
                            📺 Bật Đại Đạo Kiểm Kê (Lộ Sáng / Video Reaction)
                        </label>
                    </div>
                    <p className="text-[11.5px] text-amber-200/70 mt-2 italic leading-relaxed relative z-10">
                        <strong className="text-amber-300">Dành cho Sảng Văn:</strong> Khi bật, AI sẽ đình chỉ luật "Chống Toàn Tri". 70% dung lượng văn bản sẽ được dùng để lia camera miêu tả sự kinh hãi, hít khí lạnh, hối hận tột độ của toàn bộ khán giả/Đa vũ trụ khi xem Video về bạn.
                    </p>
                </div>
                {/* --- KẾT THÚC CHẾ ĐỘ KIỂM KÊ --- */}
            </div>


            {/* *** START OF RESTORED CHARACTER SECTION *** */}
            <div className="space-y-6">
                <fieldset className="border border-gray-600 p-4 rounded-lg">
                    <legend className="text-xl font-semibold text-sky-400 px-2 flex items-center gap-2">
                        👤 Nhân Vật Của Ngươi
                    </legend>
                    <div className="mt-4 space-y-4">
                        <div>
                            <label htmlFor="characterName" className="block text-lg font-medium text-gray-300 mb-1">Tên Nhân Vật:</label>
                            <div className="flex items-center gap-2">
                                <input type="text" name="characterName" id="characterName" value={gameSettings.characterName} onChange={handleInputChange} placeholder="VD: Lãng Vô Cầu..." className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-sky-500 focus:border-sky-500" />
                                 <button onClick={handleGenerateCharacterName} disabled={isGeneratingCharacterName || false} className="p-3 bg-sky-600 hover:bg-sky-700 rounded-lg disabled:bg-gray-500" title="✨ AI Gợi Ý Tên">
                                    {isGeneratingCharacterName ? <div className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin"></div> : '✨'}
                                </button>
                            </div>
                        </div>

                         <div>
                            <label htmlFor="characterGender" className="block text-lg font-medium text-gray-300 mb-1">Giới Tính:</label>
                            <select name="characterGender" id="characterGender" value={gameSettings.characterGender} onChange={handleInputChange} className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-sky-500 focus:border-sky-500">
                                <option value="Không xác định">Không xác định</option>
                                <option value="Nam">Nam</option>
                                <option value="Nữ">Nữ</option>
                                <option value="Khác">Khác</option>
                            </select>
                        </div>

                        <div>
                            <label htmlFor="characterPersonality" className="block text-lg font-medium text-gray-300 mb-1">Tính Cách:</label>
                            <select name="characterPersonality" id="characterPersonality" value={gameSettings.characterPersonality} onChange={handleInputChange} className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-sky-500 focus:border-sky-500">
                                {PLAYER_PERSONALITIES.map(p => <option key={p} value={p}>{p}</option>)}
                            </select>
                        </div>
                        {gameSettings.characterPersonality === 'Tùy chỉnh...' && (
                            <div>
                                <label htmlFor="customCharacterPersonality" className="block text-lg font-medium text-gray-300 mb-1">Tính Cách Tùy Chỉnh:</label>
                                <input type="text" name="customCharacterPersonality" id="customCharacterPersonality" value={gameSettings.customCharacterPersonality} onChange={handleInputChange} placeholder="VD: Vô sỉ, ham tiền, sợ vợ..." className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-sky-500 focus:border-sky-500" />
                            </div>
                        )}
                        <div>
                            <label htmlFor="characterBackstory" className="block text-lg font-medium text-gray-300 mb-1">Tiểu Sử:</label>
                            <div className="flex items-start gap-2">
                                <textarea name="characterBackstory" id="characterBackstory" value={gameSettings.characterBackstory} onChange={handleInputChange} rows="3" placeholder="Mô tả ngắn về quá khứ nhân vật..." className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-sky-500 focus:border-sky-500" />
                                <button onClick={handleGenerateBackstory} disabled={isGeneratingContent || false} className="p-3 bg-sky-600 hover:bg-sky-700 rounded-lg disabled:bg-gray-500" title="✨ AI Tạo Tiểu Sử">
                                    {isGeneratingContent ? <div className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin"></div> : '✨'}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center mt-3">
                            <input type="checkbox" name="useCharacterGoal" id="useCharacterGoal" checked={gameSettings.useCharacterGoal} onChange={handleInputChange} className="h-5 w-5 text-red-500 bg-gray-600 border-gray-500 rounded focus:ring-red-600 focus:ring-offset-gray-800" />
                            <label htmlFor="useCharacterGoal" className="ml-2 text-sm font-medium text-gray-300">Sử dụng Mục Tiêu/Động Lực Cốt Lõi (Rất quan trọng)</label>
                        </div>
                        {gameSettings.useCharacterGoal && (
                             <div>
                                <label htmlFor="characterGoal" className="block text-lg font-medium text-gray-300 mb-1">Mục Tiêu:</label>
                                <div className="flex items-center gap-2">
                                    <input type="text" name="characterGoal" id="characterGoal" value={gameSettings.characterGoal} onChange={handleInputChange} placeholder="VD: Trở thành kẻ mạnh nhất, trả thù..." className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-red-500 focus:border-red-500" />
                                    <button onClick={handleGenerateGoal} disabled={isGeneratingGoal || false} className="p-3 bg-red-600 hover:bg-red-700 rounded-lg disabled:bg-gray-500" title="✨ AI Gợi Ý Mục Tiêu">
                                        {isGeneratingGoal ? <div className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin"></div> : '✨'}
                                    </button>
                                </div>
                            </div>
                        )}
                        <div>
                            <label htmlFor="preferredInitialSkill" className="block text-lg font-medium text-gray-300 mb-1">Kỹ Năng Khởi Đầu (Tùy chọn):</label>
                             <div className="flex items-center gap-2">
                                <input type="text" name="preferredInitialSkill" id="preferredInitialSkill" value={gameSettings.preferredInitialSkill} onChange={handleInputChange} placeholder="VD: Hỏa Cầu Thuật, Kiếm Thuật Cơ Bản..." className="w-full p-3 bg-gray-600 border border-gray-500 rounded-lg focus:ring-sky-500 focus:border-sky-500" />
                                <button onClick={handleGenerateInitialSkill} disabled={isGeneratingInitialSkill || false} className="p-3 bg-sky-600 hover:bg-sky-700 rounded-lg disabled:bg-gray-500" title="✨ AI Gợi Ý Kỹ Năng">
                                    {isGeneratingInitialSkill ? <div className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin"></div> : '✨'}
                                </button>
                            </div>
                        </div>
                    </div>
                </fieldset>
            </div>
             {/* *** END OF RESTORED CHARACTER SECTION *** */}

        </div>

        <fieldset className="border-2 border-amber-600 p-4 rounded-lg mb-6 bg-gray-700/30">
            <legend className="text-xl font-semibold text-amber-300 px-2 flex items-center">
                🌍 Luật Lệ Cốt Lõi Của Thế Giới (Bất biến khi vào game)
            </legend>
            <div className="mt-3 space-y-3 max-h-60 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-amber-500 scrollbar-track-gray-700">
                {gameSettings.coreRules.map((rule, index) => (
                    <div key={rule.id} className="p-3 bg-gray-600/50 rounded-lg flex items-center gap-3">
                        <textarea
                            value={rule.content}
                            onChange={(e) => updateCoreRule(rule.id, e.target.value)}
                            placeholder="Nhập một luật lệ cốt lõi (VD: 'Tất cả rồng đều sợ nước')..."
                            className="flex-grow bg-gray-500 text-white p-2 rounded-md text-sm border border-gray-400 focus:ring-amber-500 focus:border-amber-500"
                            rows="2"
                        />
                        <button onClick={() => deleteCoreRule(rule.id)} className="bg-red-700 hover:bg-red-800 text-white font-semibold py-2 px-3 rounded-md text-sm self-center">
                            🗑️ Xóa
                        </button>
                    </div>
                ))}
            </div>
            <button onClick={addCoreRule} className="w-full mt-3 py-2 px-4 bg-amber-700 hover:bg-amber-800 text-white font-semibold rounded-lg shadow-md flex items-center justify-center text-sm">
                ➕ Thêm Luật Lệ Cốt Lõi
            </button>
        </fieldset>

        <fieldset className="border-2 border-lime-600 p-4 rounded-lg mb-6 bg-gray-700/30">
            <legend className="text-xl font-semibold text-lime-300 px-2 flex items-center">
                🏛️ Kiến Tạo Thực Thể Ban Đầu (Tùy chọn)
            </legend>
            <div className="mt-3 space-y-4 max-h-60 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-lime-500 scrollbar-track-gray-700">
                {gameSettings.initialWorldElements.map((element, index) => (
                    <div key={element.id} className="p-3 bg-gray-600/50 rounded-lg border border-gray-500">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-2">
                            <div>
                                <label htmlFor={`elementName-${index}`} className="block text-sm font-medium text-gray-300 mb-1">Tên Thực Thể:</label>
                                <input type="text" id={`elementName-${index}`} name="name" value={element.name} onChange={(e) => handleInitialElementChange(index, e)} placeholder="VD: Lão Ma Đầu..." className="w-full p-2 bg-gray-500 border border-gray-400 rounded-md focus:ring-lime-500 focus:border-lime-500 text-sm" />
                            </div>
                            <div>
                                <label htmlFor={`elementType-${index}`} className="block text-sm font-medium text-gray-300 mb-1">Loại Thực Thể:</label>
                                <select id={`elementType-${index}`} name="type" value={element.type} onChange={(e) => handleInitialElementChange(index, e)} className="w-full p-2 bg-gray-500 border border-gray-400 rounded-md focus:ring-lime-500 focus:border-lime-500 text-sm">
                                    <option value="NPC">Nhân Vật (NPC)</option>
                                    <option value="LOCATION">Địa Điểm</option>
                                    <option value="ITEM">Vật Phẩm (Lore)</option>
                                </select>
                            </div>
                             <div className="md:col-span-2"> 
                                <label htmlFor={`elementPersonality-${index}`} className="block text-sm font-medium text-gray-300 mb-1">Tính Cách (Nếu là NPC):</label>
                                <input type="text" id={`elementPersonality-${index}`} name="personality" value={element.personality} onChange={(e) => handleInitialElementChange(index, e)} placeholder="VD: Lạnh lùng, Đa nghi..." className="w-full p-2 bg-gray-500 border border-gray-400 rounded-md focus:ring-lime-500 focus:border-lime-500 text-sm" />
                            </div>
                            <div className="md:col-span-2"> 
                                <label htmlFor={`elementDesc-${index}`} className="block text-sm font-medium text-gray-300 mb-1">Mô Tả Thực Thể:</label>
                                <div className="flex items-start gap-2">
                                    <textarea id={`elementDesc-${index}`} name="description" value={element.description} onChange={(e) => handleInitialElementChange(index, e)} rows="2" placeholder="Mô tả chi tiết về thực thể này..." className="w-full p-2 bg-gray-500 border border-gray-400 rounded-md focus:ring-lime-500 focus:border-lime-500 text-sm" />
                                    <button onClick={() => handleGenerateInitialElementDescription(index)} disabled={isGeneratingInitialElementDesc[element.id] || !element.name || false} className="p-2.5 bg-lime-600 hover:bg-lime-700 rounded-md disabled:bg-gray-500 self-center" title="✨ AI Tạo Mô Tả Thực Thể">
                                        {isGeneratingInitialElementDesc[element.id] ? <div className="w-4 h-4 border-2 border-t-transparent border-white rounded-full animate-spin"></div> : '✨'}
                                    </button>
                                </div>
                            </div>
                        </div>
                        <button onClick={() => removeInitialWorldElement(element.id)} className="mt-1 text-xs bg-red-700 hover:bg-red-800 text-white py-1 px-2 rounded-md flex items-center">
                           🗑️ Xóa
                        </button>
                    </div>
                ))}
            </div>
            <button onClick={addInitialWorldElement} className="w-full mt-3 py-2 px-4 bg-lime-700 hover:bg-lime-800 text-white font-semibold rounded-lg shadow-md flex items-center justify-center text-sm">
                ➕ Thêm Thực Thể
            </button>
        </fieldset>

        <div className="flex items-center justify-center gap-4 mb-6">
            <button onClick={handleSaveSetupToFile} className="flex-1 bg-sky-600 hover:bg-sky-700 text-white font-semibold py-3 px-4 rounded-lg shadow-md transition-colors">
                💾 Lưu Thiết Lập
            </button>
            <button onClick={handleLoadClick} className="flex-1 bg-orange-600 hover:bg-orange-700 text-white font-semibold py-3 px-4 rounded-lg shadow-md transition-colors">
                ? Tải Thiết Lập
            </button>
            <input type="file" ref={fileInputRef} onChange={handleLoadSetupFromFile} accept=".json" className="hidden" />
        </div>

        <button onClick={initializeGame} disabled={isLoading || false} className="w-full bg-gradient-to-r from-green-500 to-teal-500 hover:from-green-600 hover:to-teal-600 text-white font-bold py-4 px-6 rounded-xl shadow-lg hover:shadow-xl transition-all transform hover:scale-105 text-xl disabled:from-gray-500 disabled:to-gray-600 disabled:cursor-not-allowed flex items-center justify-center">
          ➕ {isLoading ? 'Đang Khởi Tạo...' : (false ? 'Cần API Key' : 'Khởi Tạo Thế Giới')}
        </button>
         {false && <p className="text-yellow-400 text-sm mt-3 text-center">Vui lòng  của ngươi.</p>}
      </div>
    </div>
  );
}

const CollapsibleSection = ({ title, items, icon, itemColor = "text-green-300", renderItem, emptyText = "Chưa có thông tin.", onAddClick = null, defaultExpanded = false }) => {
    const [isExpanded, setIsExpanded] = useState(defaultExpanded);
    const hasItems = Array.isArray(items) ? items.length > 0 : items && Object.keys(items).length > 0;
    const itemCount = Array.isArray(items) ? items.length : 0;

    return (
        <div className="mb-6 bg-[#161B29]/80 rounded-2xl border border-white/5 shadow-md overflow-hidden transition-colors hover:border-gray-500/50">
            <div
                className="flex justify-between items-center p-4 cursor-pointer bg-gradient-to-r from-black/20 to-transparent"
                onClick={() => setIsExpanded(!isExpanded)}
            >
                <div className="flex items-center gap-3">
                    <h4 className={`text-[15px] md:text-[17px] font-bold ${itemColor} flex items-center gap-2 uppercase tracking-wide select-none`}>
                        {icon} {title}
                    </h4>
                    <span className="text-[11px] font-bold text-gray-400 bg-black/40 px-2 py-0.5 rounded-md border border-white/10 shadow-inner">
                        {itemCount} mục
                    </span>
                </div>

                <div className="flex items-center gap-3 sm:gap-4">
                    {onAddClick && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onAddClick(); }}
                            className="text-[10px] md:text-[11px] uppercase tracking-wider bg-emerald-600/20 hover:bg-emerald-500 text-emerald-400 hover:text-white px-3 py-1.5 rounded-lg transition-colors font-bold border border-emerald-500/30 flex items-center gap-1.5 shadow-sm"
                            title="Thêm mới"
                        >
                            ➕ Thêm
                        </button>
                    )}
                    <span
                        className="text-gray-500 font-bold text-lg transform transition-transform duration-300 select-none"
                        style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
                    >
                        ▼
                    </span>
                </div>
            </div>

            {isExpanded && (
                <div className="p-4 pt-2 border-t border-gray-700/50 animate-[fadeIn_0.2s_ease-out]">
                    {hasItems ? (
                        <ul className="space-y-3 text-sm">
                            {items.map((item, index) => renderItem(item, index, itemColor))}
                        </ul>
                    ) : (
                        <p className="text-gray-500 italic text-sm font-medium">{emptyText}</p>
                    )}
                </div>
            )}
        </div>
    );
};

const CharacterInfoModal = ({ knowledge, coreRules, show, onClose, characterName, finalPersonality, handleRemoveStatus, handleRemoveNpcStatus, handleRemoveNpcSkill, handleRemoveSpecificEmotion, handleDeleteNpc, setEditingNpc, setShowEditXungHoModal, coreMemories, setShowEditNpcModal, onEditGenericLore, onDeleteGenericLore, openQuickLoreModal, handleToggleNpcScene, gameSettings, setShowEditPlayerModal, onAiQuickFill, isGeneratingQuickFill, onAiGenerateCoreMemory, isGeneratingCoreMemory, onAiQuickFillPlayer, isGeneratingPlayerFill }) => {
    const [activeTab, setActiveTab] = useState('character');
    const [quickFillNpcName, setQuickFillNpcName] = useState(null); // Tên NPC đang được AI điền
    const [expandedNpc, setExpandedNpc] = useState(null); // (BƯỚC 2.2 - MẠNG LƯỚI) State quản lý Accordion NPC
    const [npcSearchTerm, setNpcSearchTerm] = useState("");
    const [npcCurrentPage, setNpcCurrentPage] = useState(1);
    const NPCS_PER_PAGE = 5;

    // Reset trang khi đổi tab hoặc gõ tìm kiếm
    useEffect(() => { setNpcCurrentPage(1); }, [activeTab, npcSearchTerm]);

    // [AUTO QUICK FILL] Tự động gọi AI điền cho NPC thiếu thông tin khi modal mở
    const autoFillQueueRef = useRef([]);
    const isAutoFillingRef = useRef(false);
    useEffect(() => {
        if (!show || !onAiQuickFill) return;
        const npcsNeedingFill = (knowledge.npcs || []).filter(
            npc => !npc.Age || !npc.HeightCm || !npc.Occupation
        );
        if (npcsNeedingFill.length === 0) return;
        autoFillQueueRef.current = [...npcsNeedingFill];
        if (isAutoFillingRef.current) return;

        const processQueue = async () => {
            isAutoFillingRef.current = true;
            while (autoFillQueueRef.current.length > 0) {
                const npc = autoFillQueueRef.current.shift();
                setQuickFillNpcName(npc.Name);
                await onAiQuickFill(npc);
            }
            setQuickFillNpcName(null);
            isAutoFillingRef.current = false;
        };
        processQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show]);

    if (!show) return null;

    const getStatusIcon = (statusType) => {
        switch (statusType?.toLowerCase()) {
            case 'buff': return '✅';
            case 'debuff': return '💔';
            case 'injury': return '⚠️';
            default: return 'ℹ️';
        }
    };

    const renderSection = (title, items, icon, itemColor = "text-green-300", renderItem, emptyText = "Chưa có thông tin.", onAddClick = null) => {
        const itemCount = Array.isArray(items) ? items.length : (items ? Object.keys(items).length : 0);
        
        return (
            <CollapsibleSection
                key={title}
                title={title}
                items={items}
                icon={icon}
                itemColor={itemColor}
                renderItem={renderItem}
                emptyText={emptyText}
                onAddClick={onAddClick}
                // (SMART UX): Dưới 3 mục thì tự động mở cho dễ nhìn, dài hơn thì tự động đóng cho gọn!
                defaultExpanded={itemCount <= 3} 
            />
        );
    };

    const tabs = [
        { id: 'character', label: 'Nhân Vật', icon: '👤' },
        { id: 'core_memories', label: 'Ký Ức Cốt Lõi', icon: '🌟' },
        { id: 'interaction', label: 'Tương Tác', icon: '🤝' },
        { id: 'world', label: 'Thế Giới', icon: '🌍' },
    ];

    const renderTabContent = () => {
        switch (activeTab) {
            case 'character':
                return (
                    <>
                        <div className="mb-8 bg-[#161B29] border-l-4 border-indigo-500 p-4 rounded-r-xl shadow-md relative">
                            <button 
                                onClick={() => setShowEditPlayerModal(true)} 
                                className="absolute top-4 right-4 text-[10px] uppercase font-bold tracking-wider bg-indigo-600/20 hover:bg-indigo-500 text-indigo-300 hover:text-white px-3 py-1.5 rounded-lg transition-colors border border-indigo-500/30 flex items-center gap-1.5 shadow-sm"
                                title="Đoạt xá, Chuyển sinh, Hợp thể"
                            >
                                ⚙️ Sửa
                            </button>
                            {/* NÚT AI TÓM TẮT NVC */}
                            {onAiQuickFillPlayer && (
                                <button
                                    onClick={onAiQuickFillPlayer}
                                    disabled={isGeneratingPlayerFill}
                                    className="absolute top-4 right-16 text-[10px] uppercase font-bold tracking-wider bg-purple-600/20 hover:bg-purple-500 text-purple-300 hover:text-white px-3 py-1.5 rounded-lg transition-colors border border-purple-500/30 flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                                    title="AI tự tóm tắt hồ sơ nhân vật chính dựa trên diễn biến truyện"
                                >
                                    {isGeneratingPlayerFill
                                        ? <><div className="w-2.5 h-2.5 border border-t-transparent border-purple-300 rounded-full animate-spin"/>AI...</>
                                        : <>✨ AI Tóm</>}
                                </button>
                            )}
                            <h4 className="text-lg font-bold text-indigo-400 mb-2 flex items-center gap-2">👤 Tổng Quan</h4>
                            {characterName && <p className="text-gray-200 text-[15px] mb-1.5"><strong>Tên:</strong> <span className="text-white font-semibold">{characterName}</span></p>}
                            {/* HeightCm / Age / Occupation badges — luôn hiển thị để người chơi biết điền */}
                            <div className="flex flex-wrap gap-2 mb-2">
                                <span className={`text-[12px] px-2.5 py-0.5 rounded-md border ${gameSettings?.characterAge ? 'text-gray-300 bg-black/30 border-white/10' : 'text-gray-500 bg-black/10 border-white/5 italic'}`}>🎂 {gameSettings?.characterAge || '?'}</span>
                                <span className={`text-[12px] px-2.5 py-0.5 rounded-md border ${gameSettings?.characterHeightCm ? 'text-gray-300 bg-black/30 border-white/10' : 'text-gray-500 bg-black/10 border-white/5 italic'}`}>🧍 {gameSettings?.characterHeightCm ? `${gameSettings.characterHeightCm} cm` : '?'}</span>
                                <span className={`text-[12px] px-2.5 py-0.5 rounded-md border ${gameSettings?.characterOccupation ? 'text-gray-300 bg-black/30 border-white/10' : 'text-gray-500 bg-black/10 border-white/5 italic'}`}>💼 {gameSettings?.characterOccupation || '?'}</span>
                            </div>
                            <p className="text-gray-300 text-[13.5px] leading-relaxed mb-1.5 border-l-2 border-gray-600/50 pl-3"><strong>Tính cách:</strong> {finalPersonality || "Chưa xác định"}</p>
                            <p className="text-gray-300 text-[13.5px] leading-relaxed mb-1.5 border-l-2 border-gray-600/50 pl-3"><strong>Tiểu sử:</strong> {gameSettings?.characterBackstory || "Chưa có"}</p>
                            {gameSettings?.useCharacterGoal && gameSettings?.characterGoal && <p className="text-rose-300/90 text-[13.5px] leading-relaxed mt-1.5 border-l-2 border-rose-500/30 pl-3 font-medium"><strong>🎯 Mục tiêu:</strong> {gameSettings.characterGoal}</p>}
                        </div>
                        
                        {/* --- (MỚI 2.1) CHÈN MỤC DANH HIỆU VÀO TAB NHÂN VẬT --- */}
                        {renderSection("Danh Hiệu & Uy Danh", knowledge.titles, '🏆', "text-indigo-400", (item, index, color) => (
                            <li key={`title-${index}`} className="p-4 bg-indigo-900/20 border border-indigo-500/30 rounded-xl shadow-sm hover:bg-indigo-900/40 transition-all flex justify-between items-start gap-3">
                                <div className="flex-grow">
                                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                                        <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-300 bg-indigo-950/60 px-2.5 py-1 rounded-md border border-indigo-500/30">[{item.Scope || item.Region || 'Chung'}]</span>
                                        <strong className="text-indigo-100 text-base">{item.Name || "Danh hiệu không tên"}</strong>
                                    </div>
                                    <p className="text-[13.5px] leading-relaxed text-gray-200 mb-3">{cleanLoreDescription(item.Effect || item.Description)}</p>
                                    <div className="flex flex-wrap gap-2">
                                        {item.Faction && <span className="text-[11px] font-semibold text-rose-300 bg-rose-950/40 px-2.5 py-1 rounded-md border border-rose-500/20">Phe: {item.Faction}</span>}
                                        {item.Tone && <span className="text-[11px] font-semibold text-amber-300 bg-amber-950/40 px-2.5 py-1 rounded-md border border-amber-500/20">Thái độ: {item.Tone}</span>}
                                    </div>
                                </div>
                                <div className="flex-shrink-0 flex gap-2 flex-col sm:flex-row mt-1 sm:mt-0">
                                    <button onClick={() => onEditGenericLore(item, 'titles')} className="text-[10px] uppercase font-bold tracking-wider bg-sky-600/20 hover:bg-sky-500 text-sky-300 hover:text-white px-3 py-2 rounded-lg transition-colors border border-sky-500/30" title="Sửa danh hiệu">Sửa</button>
                                    <button onClick={() => onDeleteGenericLore(item, 'titles')} className="text-[10px] uppercase font-bold tracking-wider bg-red-600/20 hover:bg-red-500 text-red-400 hover:text-white px-3 py-2 rounded-lg transition-colors border border-red-500/30" title="Xóa danh hiệu">Xóa</button>
                                </div>
                            </li>
                        ), "Kẻ vô danh tiểu tốt.", () => onEditGenericLore({ id: crypto.randomUUID(), Name: '', Description: '', Scope: 'Chung', Faction: 'Tất cả', Tone: 'Trung lập', Effect: '' }, 'titles'))}
                        {/* ---------------------------------------------------- */}

                        {renderSection("Trạng Thái", knowledge.playerStatus, 'ℹ️', "text-blue-400", (item, index, color) => {
                            let bgTint = 'bg-blue-900/10', borderTint = 'border-blue-500/30', textTint = 'text-blue-200', iconBg = 'bg-blue-500/20', effectBorder = 'border-l-blue-400';
                            if (item.type === 'buff') { bgTint = 'bg-green-900/10'; borderTint = 'border-green-500/30'; textTint = 'text-green-200'; iconBg = 'bg-green-500/20'; effectBorder = 'border-l-green-400'; }
                            else if (item.type === 'debuff') { bgTint = 'bg-rose-900/10'; borderTint = 'border-rose-500/30'; textTint = 'text-rose-200'; iconBg = 'bg-rose-500/20'; effectBorder = 'border-l-rose-400'; }
                            else if (item.type === 'injury') { bgTint = 'bg-amber-900/10'; borderTint = 'border-amber-500/30'; textTint = 'text-amber-200'; iconBg = 'bg-amber-500/20'; effectBorder = 'border-l-amber-400'; }
                            
                            return (
                            <li key={`status-${index}`} className={`p-4 ${bgTint} border ${borderTint} rounded-xl shadow-sm hover:opacity-90 transition-all flex justify-between items-start gap-3`}>
                                <div className="flex-grow">
                                    <div className="flex items-center gap-3 mb-2">
                                        <span className={`w-8 h-8 rounded-lg ${iconBg} flex items-center justify-center text-lg shadow-inner border border-white/5`}>{getStatusIcon(item.type)}</span>
                                        <strong className={`text-base ${textTint}`}>{item.Name || item.name || "Trạng thái không tên"}</strong>
                                    </div>
                                    <p className="text-[13.5px] leading-relaxed text-gray-300 mb-3">{cleanLoreDescription(item.description || item.Description)}</p>
                                    
                                    {/* (FIX JSON CŨ) Đã dùng hàm extractSafeValue toàn năng để lọc rác */}
                                    {item.effects && (
                                        <div className={`mb-3 text-[12.5px] text-gray-200 bg-black/50 p-2.5 rounded-r-lg rounded-l-sm border border-white/10 border-l-2 ${effectBorder}`}>
                                            ⚡ {extractSafeValue(item.effects, 'effects')}
                                        </div>
                                    )}
                                    
                                    <div className="flex flex-wrap gap-2 text-[11.5px] font-medium">
                                        {item.duration && <span className="bg-black/50 text-gray-200 px-2.5 py-1 rounded-md border border-white/10 flex items-center gap-1.5"><span className="opacity-70">⏳</span> {item.duration}</span>}
                                        {item.source && <span className="bg-black/50 text-gray-200 px-2.5 py-1 rounded-md border border-white/10 flex items-center gap-1.5"><span className="opacity-70">🎯</span> {item.source}</span>}
                                        {item.group && <span className="bg-black/50 text-gray-200 px-2.5 py-1 rounded-md border border-white/10 flex items-center gap-1.5"><span className="opacity-70">🏷️</span> {item.group}</span>}
                                    </div>
                                </div>
                                <div className="flex-shrink-0 flex gap-2 flex-col sm:flex-row mt-1 sm:mt-0">
                                    <button onClick={() => onEditGenericLore(item, 'playerStatus')} className="text-[10px] uppercase font-bold tracking-wider bg-sky-600/20 hover:bg-sky-500 text-sky-300 hover:text-white px-3 py-2 rounded-lg transition-colors border border-sky-500/30" title="Sửa trạng thái">Sửa</button>
                                    <button onClick={() => onDeleteGenericLore(item, 'playerStatus')} className="text-[10px] uppercase font-bold tracking-wider bg-red-600/20 hover:bg-red-500 text-red-400 hover:text-white px-3 py-2 rounded-lg transition-colors border border-red-500/30" title="Xóa trạng thái">Xóa</button>
                                </div>
                            </li>
                            );
                        }, "Không có trạng thái nào đang hoạt động.", () => onEditGenericLore({ id: crypto.randomUUID(), name: '', description: '', type: 'neutral', duration: 'vô hạn', effects: '', source: 'Hệ thống' }, 'playerStatus'))}
                        
                        {renderSection("Kỹ Năng", knowledge.playerSkills, '⚡', "text-yellow-400", (item, index, color) => {
                            return (
                                 <li key={`skill-${index}`} className="p-4 bg-amber-900/10 border border-amber-500/30 rounded-xl shadow-sm hover:bg-amber-900/20 transition-all flex justify-between items-start gap-3">
                                    <div className="flex-grow">
                                        {/* (FIX) Thêm icon ⚡ cho đồng bộ với layout của tab Trạng Thái */}
                                        <div className="flex items-center gap-3 mb-2">
                                            <span className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center text-lg shadow-inner border border-white/5">⚡</span>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <strong className="text-amber-200 text-base">{item.Name || item.name || "Kỹ năng không tên"}</strong>
                                                
                                                {/* Đổi từ vàng chóe sang nền mờ, viền vàng, chữ vàng sáng để dịu mắt */}
                                                {(item.level || item.Level) && <span className="text-[10px] uppercase font-bold tracking-widest text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30 shadow-sm">Cấp: {item.level || item.Level}</span>}
                                            </div>
                                        </div>
                                        <p className="text-[13.5px] leading-relaxed text-gray-300 mb-3">{cleanLoreDescription(item.description || item.Description)}</p>
                                        
                                        {/* (FIX) Đồng bộ toàn bộ Tags về font-medium và nền bg-black/50, xóa bỏ sự lộn xộn của các hệ màu chóe */}
                                        <div className="flex flex-wrap gap-2 text-[11.5px] font-medium">
                                            {(item.Type || item.type) && <span className="bg-black/50 text-gray-200 px-2.5 py-1 rounded-md border border-white/10 flex items-center gap-1.5"><span className="text-sky-400 opacity-80">🔹 Hệ:</span> {item.Type || item.type}</span>}
                                            {(item.Tier || item.tier) && <span className="bg-black/50 text-gray-200 px-2.5 py-1 rounded-md border border-white/10 flex items-center gap-1.5"><span className="text-purple-400 opacity-80">🔸 Bậc:</span> {item.Tier || item.tier}</span>}
                                            
                                            {item.Tags && Array.isArray(item.Tags) && item.Tags.map(t => <span key={t} className="bg-black/50 text-gray-400 px-2.5 py-1 rounded-md border border-white/10">#{t}</span>)}
                                        </div>
                                    </div>
                                    <div className="flex-shrink-0 flex gap-2 flex-col sm:flex-row mt-1 sm:mt-0">
                                        <button onClick={() => onEditGenericLore(item, 'playerSkills')} className="text-[10px] uppercase font-bold tracking-wider bg-sky-600/20 hover:bg-sky-500 text-sky-300 hover:text-white px-3 py-2 rounded-lg transition-colors border border-sky-500/30" title="Sửa kỹ năng">Sửa</button>
                                        <button onClick={() => onDeleteGenericLore(item, 'playerSkills')} className="text-[10px] uppercase font-bold tracking-wider bg-red-600/20 hover:bg-red-500 text-red-400 hover:text-white px-3 py-2 rounded-lg transition-colors border border-red-500/30" title="Xóa kỹ năng">Xóa</button>
                                    </div>
                                </li>
                            );
                        }, "Chưa học được kỹ năng nào.", () => onEditGenericLore({ id: crypto.randomUUID(), Name: '', Description: '', level: 'Sơ Cấp', Type: 'Chủ Động', Tier: 'Sơ Cấp', Tags: [] }, 'playerSkills'))}
                        
                        {renderSection("Balo Đồ", knowledge.inventory, '🎒', "text-orange-500", (item, index, color) => (
                            <li key={`inventory-${index}`} className="p-4 bg-orange-900/10 border border-orange-500/30 rounded-xl shadow-sm hover:bg-orange-900/20 transition-all flex justify-between items-start gap-3">
                                <div className="flex-grow">
                                    <strong className="text-orange-200 text-base mb-1.5 block">{item.Name || item.name || "Vật phẩm không tên"}</strong>
                                    <p className="text-[13.5px] leading-relaxed text-gray-200 mb-3">{cleanLoreDescription(item.description || item.Description)}</p>
                                    <div className="flex flex-wrap gap-2 text-[11px] font-medium">
                                        <span className="bg-black/40 text-gray-300 px-2.5 py-1 rounded-md border border-white/10 flex items-center gap-1.5"><span className="opacity-70">📦</span> {item.Type || item.type || "Chưa rõ"}</span>
                                        {item.Equippable && <span className="bg-emerald-900/20 text-emerald-300 px-2.5 py-1 rounded-md border border-emerald-500/30 flex items-center gap-1.5">🛡️ Có thể trang bị</span>}
                                        {item.Usable && <span className="bg-sky-900/20 text-sky-300 px-2.5 py-1 rounded-md border border-sky-500/30 flex items-center gap-1.5">✋ Có thể dùng</span>}
                                        {item.Consumable && <span className="bg-rose-900/20 text-rose-300 px-2.5 py-1 rounded-md border border-rose-500/30 flex items-center gap-1.5">💊 Tiêu hao</span>}
                                        {typeof item.Uses === 'number' && <span className="bg-purple-900/20 text-purple-300 px-2.5 py-1 rounded-md border border-purple-500/30 flex items-center gap-1.5">🔄 Còn {item.Uses} lần</span>}
                                    </div>
                                </div>
                                <div className="flex-shrink-0 flex gap-2 flex-col sm:flex-row mt-1 sm:mt-0">
                                    <button onClick={() => onEditGenericLore(item, 'inventory')} className="text-[10px] uppercase font-bold tracking-wider bg-sky-600/20 hover:bg-sky-500 text-sky-300 hover:text-white px-3 py-2 rounded-lg transition-colors border border-sky-500/30" title="Sửa vật phẩm">Sửa</button>
                                    <button onClick={() => onDeleteGenericLore(item, 'inventory')} className="text-[10px] uppercase font-bold tracking-wider bg-red-600/20 hover:bg-red-500 text-red-400 hover:text-white px-3 py-2 rounded-lg transition-colors border border-red-500/30" title="Xóa vật phẩm">Xóa</button>
                                </div>
                            </li>
                        ), "Balo trống rỗng.", () => onEditGenericLore({ id: crypto.randomUUID(), Name: '', Description: '', Type: 'Vật phẩm', Uses: 1, Equippable: false, Consumable: true, Usable: true }, 'inventory'))}
                    </>
                );          
            case 'core_memories':
                return (
                    <div>
                        {/* NÚT AI TẠO KÝ ỨC CỐT LÕI */}
                        <div className="mb-5 p-4 bg-amber-950/20 border border-amber-500/30 rounded-xl flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                            <div>
                                <h4 className="text-sm font-bold text-amber-300 mb-1 flex items-center gap-2">🤖 AI Phân Tích Kí Ức Cốt Lõi</h4>
                                <p className="text-[12px] text-gray-400 leading-relaxed">AI sẽ đọc toàn bộ diễn biến truyện và tự động tóm tắt các sự kiện quan trọng nhất, không thể xóa bỏ.</p>
                            </div>
                            <button
                                onClick={onAiGenerateCoreMemory}
                                disabled={isGeneratingCoreMemory}
                                className="flex-shrink-0 text-[12px] font-bold uppercase tracking-wider px-4 py-2.5 rounded-xl bg-amber-600/80 hover:bg-amber-500 text-white border border-amber-400/30 transition-all disabled:opacity-50 flex items-center gap-2 shadow-md"
                            >
                                {isGeneratingCoreMemory
                                    ? <><div className="w-3.5 h-3.5 border-2 border-t-transparent border-white rounded-full animate-spin"/>Đang phân tích...</>
                                    : <>✨ Tạo / Cập nhật</>}
                            </button>
                        </div>
                        {renderSection("Ký Ức Cốt Lõi", coreMemories, '🌟', "text-amber-400", (memory, index) => (
                            <li key={`core-mem-${index}`} className="p-4 bg-gradient-to-r from-amber-900/40 to-transparent border border-amber-500/40 border-l-4 border-l-amber-400 rounded-xl shadow-md hover:from-amber-900/60 transition-all flex items-start gap-4">
                                <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-amber-500/20 text-xl border border-amber-500/30 shadow-inner flex-shrink-0 mt-0.5">🌟</span>
                                <div className="flex-grow text-[13.5px] text-gray-200 font-medium leading-relaxed italic bg-black/40 p-3.5 rounded-lg border border-white/5 shadow-inner">
                                    "{memory.content}"
                                </div>
                            </li>
                        ), "Chưa có ký ức cốt lõi nào. Bấm nút AI phía trên để tạo.")}
                    </div>
                );     
            case 'interaction': {
                // --- (MỚI) LOGIC TÌM KIẾM -> SORT -> PHÂN TRANG ---
                const processedNpcs = (knowledge.npcs || [])
                    .filter(npc => (npc.Name || "").toLowerCase().includes(npcSearchTerm.toLowerCase()))
                    // Đẩy NPC đang ở hiện trường (isInScene) lên đầu danh sách
                    .sort((a, b) => (b.isInScene === true ? 1 : 0) - (a.isInScene === true ? 1 : 0));
                
                const totalPages = Math.ceil(processedNpcs.length / NPCS_PER_PAGE) || 1;
                const paginatedNpcs = processedNpcs.slice((npcCurrentPage - 1) * NPCS_PER_PAGE, npcCurrentPage * NPCS_PER_PAGE);

                return (
                    <div className="flex flex-col h-full">
                        {/* RENDER ACCORDION DANH SÁCH NPC (Đã phân trang) */}
                        {renderSection("Danh Sách Nhân Vật", paginatedNpcs, '🗣️', "text-sky-400", (npc, index, color) => {
                            const isExpanded = expandedNpc === npc.Name;
                            const relationship = knowledge.relationships ? knowledge.relationships[npc.Name] : null;
                            const displayName = processNarration(npc.Name || "Không rõ tên");

                            return (
                                <li key={`npc-${index}`} className={`text-gray-300 bg-[#161B29] border-l-4 rounded-r-xl shadow-md hover:bg-[#1D2438] transition-colors overflow-hidden ${npc.isInScene ? 'border-green-500' : 'border-sky-500'}`}>
                                    
                                    {/* --- Accordion Header --- */}
                                    <div 
                                        className="p-4 cursor-pointer flex justify-between items-center"
                                        onClick={() => setExpandedNpc(isExpanded ? null : npc.Name)}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <strong className={`text-lg ${npc.isInScene ? 'text-green-400' : color}`}>{displayName}</strong>
                                                <span className={`text-[12px] px-2 py-0.5 rounded-md ${npc.Age ? 'text-gray-400 bg-black/30' : 'text-gray-600 bg-black/10 italic'}`}>🎂 {npc.Age || '?'}</span>
                                                <span className={`text-[12px] px-2 py-0.5 rounded-md ${npc.HeightCm ? 'text-gray-400 bg-black/30' : 'text-gray-600 bg-black/10 italic'}`}>🧍 {npc.HeightCm ? `${npc.HeightCm}cm` : '?'}</span>
                                                <span className={`text-[12px] px-2 py-0.5 rounded-md ${npc.Occupation ? 'text-gray-400 bg-black/30' : 'text-gray-600 bg-black/10 italic'}`}>💼 {npc.Occupation || '?'}</span>
                                                {/* Nút AI điền nhanh khi thiếu thông tin */}
                                                {(!npc.Age || !npc.HeightCm || !npc.Occupation) && onAiQuickFill && (
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setQuickFillNpcName(npc.Name);
                                                            onAiQuickFill(npc);
                                                        }}
                                                        disabled={quickFillNpcName === npc.Name && isGeneratingQuickFill}
                                                        className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-purple-900/40 border border-purple-500/40 text-purple-300 hover:bg-purple-700/60 transition-all disabled:opacity-50 flex items-center gap-1"
                                                        title="AI tự điền tuổi, chiều cao, nghề nghiệp"
                                                    >
                                                        {(quickFillNpcName === npc.Name && isGeneratingQuickFill)
                                                            ? <><div className="w-2.5 h-2.5 border border-t-transparent border-purple-300 rounded-full animate-spin"/>AI...</>
                                                            : <>✨ AI Điền</>}
                                                    </button>
                                                )}
                                            </div>
                                            
                                            {/* (MỚI) NÚT MẮT THẦN CHỈNH TỌA ĐỘ VẬT LÝ NHANH */}
                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleToggleNpcScene && handleToggleNpcScene(npc.Name, npc.isInScene); }}
                                                className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md border transition-all shadow-sm ${npc.isInScene ? 'bg-green-900/40 text-green-400 border-green-500/50 hover:bg-rose-900/60 hover:text-rose-400 hover:border-rose-500/80' : 'bg-gray-800 text-gray-500 border-gray-600 hover:bg-green-900/60 hover:text-green-400 hover:border-green-500/80'}`}
                                                title={npc.isInScene ? "Nhân vật đang Ở ĐÂY. Nhấn để vứt về nhà (Off-screen)" : "Nhân vật đang VẮNG MẶT. Nhấn để kéo tới hiện trường!"}
                                            >
                                                {npc.isInScene ? '👁️ Có Mặt' : '🚪 Vắng Mặt'}
                                            </button>

                                        </div>
                                        <div className="flex items-center gap-4">
                                            <span className="hidden md:inline-block text-[11px] text-sky-300/80 italic max-w-[250px] truncate">{npc.Persona || npc.Personality || "Bình thường"}</span>
                                            <span className="text-sky-500 font-bold text-lg transform transition-transform duration-300" style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                                                ▼
                                            </span>
                                        </div>
                                    </div>

                                    {/* --- Accordion Body --- */}
                                    {isExpanded && (
                                        <div className="p-4 pt-0 border-t border-gray-700/50 space-y-4 bg-black/10 animate-[fadeIn_0.2s_ease-out]">
                                            <div className="flex justify-end gap-2 mb-2 mt-3">
                                                <button 
                                                    onClick={(e) => { e.stopPropagation(); setEditingNpc(npc); setShowEditNpcModal(true); }}
                                                    className="bg-sky-600/80 hover:bg-sky-500 text-white font-bold py-1.5 px-3 rounded-md text-xs shadow-sm transition-colors flex items-center gap-1.5"
                                                >
                                                    ⚙️ Sửa
                                                </button>
                                                <button 
                                                    onClick={(e) => { e.stopPropagation(); handleDeleteNpc(npc.Name); }}
                                                    className="bg-red-600/80 hover:bg-red-500 text-white font-bold py-1.5 px-3 rounded-md text-xs shadow-sm transition-colors flex items-center gap-1.5"
                                                >
                                                    🗑️ Xóa
                                                </button>
                                            </div>

                                            <div>
                                                <h5 className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">Tiểu sử / Ngoại hình:</h5>
                                                <p className="text-[13.5px] text-gray-300 leading-relaxed border-l-2 border-gray-600/50 pl-3">{cleanLoreDescription(processNarration(npc.Description))}</p>
                                                <div className="flex flex-wrap gap-3 mt-3">
                                                    <div className={`text-[12px] px-2 py-1 rounded-md border ${npc.HeightCm ? 'bg-black/30 border-white/5' : 'bg-black/10 border-white/5 opacity-50'}`}>🧍 Chiều cao: <strong className="text-cyan-300">{npc.HeightCm ? `${npc.HeightCm} cm` : '—'}</strong></div>
                                                    <div className={`text-[12px] px-2 py-1 rounded-md border ${npc.Age ? 'bg-black/30 border-white/5' : 'bg-black/10 border-white/5 opacity-50'}`}>🎂 Tuổi: <strong className="text-cyan-300">{npc.Age || '—'}</strong></div>
                                                    <div className={`text-[12px] px-2 py-1 rounded-md border ${npc.Occupation ? 'bg-black/30 border-white/5' : 'bg-black/10 border-white/5 opacity-50'}`}>💼 Nghề: <strong className="text-cyan-300">{npc.Occupation || '—'}</strong></div>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                                                {(npc.TrueEgo || npc.Personality) && (
                                                    <div className="bg-rose-950/20 p-3 rounded-lg border border-rose-500/20 shadow-inner">
                                                        <h5 className="text-[10px] font-bold uppercase tracking-wider text-rose-400 mb-1.5 flex items-center gap-1.5"><span>🩸</span> Bản Ngã (Thật):</h5>
                                                        <p className="text-[12.5px] text-rose-200/90 leading-relaxed font-medium">{processNarration(npc.TrueEgo || npc.Personality)}</p>
                                                    </div>
                                                )}
                                                {npc.Persona && (
                                                    <div className="bg-sky-950/20 p-3 rounded-lg border border-sky-500/20 shadow-inner">
                                                        <h5 className="text-[10px] font-bold uppercase tracking-wider text-sky-400 mb-1.5 flex items-center gap-1.5"><span>🎭</span> Vỏ Bọc (Diễn):</h5>
                                                        <p className="text-[12.5px] text-sky-200/90 leading-relaxed font-medium">{processNarration(npc.Persona)}</p>
                                                    </div>
                                                )}
                                            </div>
                                            
                                            {npc.StateOfMind && (
                                                <div className="bg-amber-950/20 p-3 rounded-lg border border-amber-500/30 mt-2 shadow-[0_0_15px_rgba(245,158,11,0.05)]">
                                                    <h5 className="text-[11px] font-bold uppercase tracking-wider text-amber-400 mb-1.5 flex items-center gap-1.5"><span className="animate-pulse text-sm">⚡</span> Tình Trạng Tâm Lý (Hiện Tại):</h5>
                                                    <p className="text-[13.5px] text-amber-100 font-medium leading-relaxed italic border-l-2 border-amber-500/40 pl-3">{processNarration(npc.StateOfMind)}</p>
                                                </div>
                                            )}

                                            {npc.Goal && (
                                                <div>
                                                    <h5 className="text-[11px] font-bold uppercase tracking-wider text-rose-400 mb-1">Mục tiêu:</h5>
                                                    <p className="text-[13px] text-gray-300 bg-black/30 p-2.5 rounded-lg border border-white/5">{processNarration(npc.Goal)}</p>
                                                </div>
                                            )}
                                            
                                            {npc.Boundaries && (
                                                <div>
                                                    <h5 className="text-[11px] font-bold uppercase tracking-wider text-red-500 mb-1">🚫 Vùng Cấm / Ranh Giới:</h5>
                                                    <p className="text-[13px] text-red-200 bg-red-950/20 p-2.5 rounded-lg border border-red-500/20 font-medium">{processNarration(npc.Boundaries)}</p>
                                                </div>
                                            )}

                                            {npc.Plan && npc.Plan.length > 0 && (
                                                <div>
                                                    <h5 className="text-[11px] font-bold uppercase tracking-wider text-amber-400 mb-1">Kế hoạch:</h5>
                                                    <ul className="space-y-1 bg-black/30 p-2.5 rounded-lg border border-white/5 list-decimal list-inside">
                                                        {npc.Plan.map((step, pIndex) => (
                                                            <li key={pIndex} className={`text-[13px] ${step.completed ? 'line-through text-gray-500' : 'text-gray-300'}`}>
                                                                {processNarration(step.text)}
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                            
                                            {/* ĐÃ CHÉM BAY KHỐI "KÝ ỨC VỀ BẠN" Ở ĐÂY ĐỂ UI SẠCH SẼ NHƯ HÌNH SỐ 3 (Dữ liệu vẫn chạy ngầm) */}

                                            {/* HIỂN THỊ TRẠNG THÁI CỦA NPC (ĐÃ CÓ NÚT THÊM MỚI VÀ XÓA TOOLTIP TRẮNG) */}
                                            <div className="border-t border-gray-600/50 pt-3 mt-3">
                                                <div className="flex justify-between items-center mb-2">
                                                    <h5 className="text-[11px] font-bold uppercase tracking-wider text-blue-400">Trạng thái hiện tại:</h5>
                                                    <button 
                                                        onClick={(e) => { 
                                                            e.stopPropagation(); 
                                                            onEditGenericLore({ id: crypto.randomUUID(), name: '', description: '', type: 'neutral', duration: 'vô hạn', effects: '', source: 'Hệ thống', _npcName: npc.Name }, 'npcStatus'); 
                                                        }}
                                                        className="text-[10px] uppercase tracking-wider bg-emerald-600/20 hover:bg-emerald-500 text-emerald-400 hover:text-white px-2 py-1 rounded-md transition-colors font-bold border border-emerald-500/30 flex items-center gap-1 shadow-sm"
                                                    >
                                                        ➕ Thêm
                                                    </button>
                                                </div>
                                                
                                                {npc.statuses && npc.statuses.length > 0 ? (
                                                    <div className="flex flex-wrap gap-2">
                                                        {npc.statuses.map((status, sIdx) => {
                                                            let icon = 'ℹ️', borderColor = 'border-blue-500/30', textColor = 'text-blue-300';
                                                            switch (status.type?.toLowerCase()) {
                                                                case 'buff': icon = '✅'; borderColor = 'border-green-500/30'; textColor = 'text-green-300'; break;
                                                                case 'debuff': icon = '💔'; borderColor = 'border-red-500/30'; textColor = 'text-red-300'; break;
                                                                case 'injury': icon = '⚠️'; borderColor = 'border-amber-500/30'; textColor = 'text-amber-300'; break;
                                                            }
                                                            return (
                                                                <div key={sIdx} 
                                                                    className={`group flex items-center px-2.5 py-1.5 rounded-lg border bg-black/40 shadow-sm cursor-pointer hover:bg-black/60 transition-colors ${borderColor}`} 
                                                                    onClick={(e) => { e.stopPropagation(); openQuickLoreModal && openQuickLoreModal(status, 'playerStatus'); }}
                                                                    // ĐÃ CHÉM BAY CÁI "title='Nhấn để xem chi tiết'" Ở ĐÂY ĐỂ TRỊ BỆNH TRẮNG BÓC
                                                                >
                                                                    <span className="text-[10px] mr-1.5 opacity-80">{icon}</span>
                                                                    <span className={`text-[11.5px] font-medium ${textColor}`}>{status.name}</span>
                                                                    
                                                                    {/* NÚT SỬA VÀ XÓA - TO HƠN TRÊN ĐIỆN THOẠI VÀ LUÔN HIỂN THỊ */}
                                                                    <div className="ml-2 sm:pl-2 sm:border-l sm:border-white/10 flex items-center gap-2 sm:gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                                                        <button onClick={(e) => { e.stopPropagation(); onEditGenericLore({ ...status, _npcName: npc.Name }, 'npcStatus'); }} className="text-sky-400 hover:text-sky-300 transition-colors font-bold text-[14px] sm:text-[10.5px] p-1.5 sm:p-0 bg-sky-900/40 sm:bg-transparent rounded-md sm:rounded-none border border-sky-500/30 sm:border-none flex items-center justify-center leading-none" title="Sửa trạng thái">✏️</button>
                                                                        <button onClick={(e) => { e.stopPropagation(); handleRemoveNpcStatus(npc.Name, status.name); }} className="text-rose-400 sm:text-gray-500 hover:text-red-400 transition-colors font-bold text-[16px] sm:text-[14px] p-1 sm:p-0 bg-rose-900/30 sm:bg-transparent rounded-md sm:rounded-none border border-rose-500/30 sm:border-none leading-none flex items-center justify-center w-6 h-6 sm:w-auto sm:h-auto" title="Xóa trạng thái">&times;</button>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                ) : (
                                                    <p className="text-[12px] text-gray-500 italic font-medium mt-1">Bình thường, không có gì đáng ngại.</p>
                                                )}
                                            </div>

                                            {/* HIỂN THỊ KỸ NĂNG CỦA NPC (MỚI) */}
                                            <div className="border-t border-gray-600/50 pt-3 mt-3">
                                                <div className="flex justify-between items-center mb-2">
                                                    <h5 className="text-[11px] font-bold uppercase tracking-wider text-yellow-400">Kỹ năng / Tu vi:</h5>
                                                    <button 
                                                        onClick={(e) => { 
                                                            e.stopPropagation(); 
                                                            onEditGenericLore({ id: crypto.randomUUID(), Name: '', Description: '', level: 'Sơ Cấp', Type: 'Bẩm sinh', Tier: 'Sơ Cấp', Tags: [], _npcName: npc.Name }, 'npcSkills'); 
                                                        }}
                                                        className="text-[10px] uppercase tracking-wider bg-yellow-600/20 hover:bg-yellow-500 text-yellow-400 hover:text-white px-2 py-1 rounded-md transition-colors font-bold border border-yellow-500/30 flex items-center gap-1 shadow-sm"
                                                    >
                                                        ➕ Thêm K.Năng
                                                    </button>
                                                </div>
                                                {npc.skills && npc.skills.length > 0 ? (
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                        {npc.skills.map((skill, skIdx) => (
                                                            <div key={skIdx} 
                                                                className="group flex flex-col p-2.5 rounded-lg border bg-black/40 shadow-sm border-yellow-500/30 hover:bg-black/60 transition-colors relative cursor-pointer"
                                                                onClick={(e) => { e.stopPropagation(); openQuickLoreModal && openQuickLoreModal(skill, 'playerSkills'); }}
                                                            >
                                                                <div className="flex justify-between items-start gap-2">
                                                                    <div className="flex-grow min-w-0">
                                                                        <div className="flex items-center gap-1.5 mb-1.5">
                                                                            <span className="text-[12px] opacity-80">⚡</span>
                                                                            <span className="text-[11.5px] font-bold text-yellow-300 truncate">{skill.Name}</span>
                                                                        </div>
                                                                        <div className="flex flex-wrap gap-1.5">
                                                                            {skill.level && <span className="text-[9px] uppercase font-bold text-yellow-200 bg-yellow-900/40 px-1.5 py-0.5 rounded border border-yellow-500/30">Cấp: {skill.level}</span>}
                                                                            {skill.Type && <span className="text-[9px] uppercase font-bold text-sky-200 bg-sky-900/40 px-1.5 py-0.5 rounded border border-sky-500/30">{skill.Type}</span>}
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex items-center gap-2 sm:gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex-shrink-0">
                                                                        <button onClick={(e) => { e.stopPropagation(); onEditGenericLore({ ...skill, _npcName: npc.Name }, 'npcSkills'); }} className="text-sky-400 hover:text-sky-300 font-bold text-[14px] sm:text-[10.5px] p-1.5 sm:p-0 bg-sky-900/40 sm:bg-transparent rounded-md sm:rounded-none border border-sky-500/30 sm:border-none leading-none flex items-center justify-center">✏️</button>
                                                                        <button onClick={(e) => { e.stopPropagation(); handleRemoveNpcSkill(npc.Name, skill.Name); }} className="text-rose-400 sm:text-gray-500 hover:text-red-400 font-bold text-[16px] sm:text-[14px] p-1 sm:p-0 bg-rose-900/30 sm:bg-transparent rounded-md sm:rounded-none border border-rose-500/30 sm:border-none leading-none w-6 h-6 sm:w-auto sm:h-auto flex items-center justify-center">&times;</button>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <p className="text-[12px] text-gray-500 italic font-medium mt-1">Chưa rõ kỹ năng.</p>
                                                )}
                                            </div>

                                            {/* ĐÃ XÓA BỎ 3 KHỐI: "KÝ ỨC VỀ BẠN", "TÌNH CẢM", VÀ "SỔ THÙ VẶT" ĐỂ UI ĐƠN GIẢN NHƯ HÌNH 3 */}

                                            <div className="border-t border-gray-600/50 pt-3 mt-3 flex items-center justify-between">
                                                <div className="text-[12px] bg-black/30 px-3 py-1.5 rounded-lg border border-white/5">
                                                    <span className="text-gray-400">Ngươi gọi:</span> <span className="text-cyan-300 font-semibold">{npc.XungHoPlayer || "Chưa rõ"}</span>
                                                    <span className="mx-3 text-gray-600">|</span>
                                                    <span className="text-gray-400">Gọi ngươi:</span> <span className="text-cyan-300 font-semibold">{npc.XungHoNPC || "Chưa rõ"}</span>
                                                </div>
                                                <button 
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setEditingNpc(npc);
                                                        setShowEditXungHoModal(true);
                                                    }}
                                                    className="text-cyan-400 hover:text-white hover:bg-cyan-600 text-[10px] font-bold uppercase tracking-wider bg-cyan-900/40 px-3 py-2 rounded-lg transition-colors border border-cyan-500/30"
                                                >
                                                    Sửa Xưng Hô
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </li>
                            );
                        }, "Chưa gặp gỡ ai.")}

                        {/* BỘ NÚT CHUYỂN TRANG (Pagination) */}
                        {totalPages > 1 && (
                            <div className="flex justify-center items-center gap-3 mt-4 pt-4 border-t border-gray-600/30">
                                <button 
                                    onClick={() => setNpcCurrentPage(p => Math.max(1, p - 1))}
                                    disabled={npcCurrentPage === 1}
                                    className="px-4 py-2 bg-[#2E3C56] text-white text-sm font-bold rounded-lg hover:bg-indigo-500 disabled:opacity-30 transition-colors shadow-sm"
                                >
                                    « Trước
                                </button>
                                <div className="text-sm text-gray-300 font-semibold bg-[#161B29] px-4 py-2 rounded-lg border border-[#2E3C56]">
                                    Trang <span className="text-sky-400">{npcCurrentPage}</span> / {totalPages}
                                </div>
                                <button 
                                    onClick={() => setNpcCurrentPage(p => Math.min(totalPages, p + 1))}
                                    disabled={npcCurrentPage === totalPages}
                                    className="px-4 py-2 bg-[#2E3C56] text-white text-sm font-bold rounded-lg hover:bg-indigo-500 disabled:opacity-30 transition-colors shadow-sm"
                                >
                                    Sau »
                                </button>
                            </div>
                        )}
                    </div>
                );
            }
            case 'world':
                return (
                    <>
                        {renderSection("Luật Lệ Cốt Lõi (Bất biến)", coreRules, '🌍', "text-emerald-400", (rule, index) => (
                            <li key={`cr-${index}`} className="p-4 bg-gradient-to-r from-emerald-900/40 to-transparent border border-emerald-500/40 border-l-4 border-l-emerald-400 rounded-xl shadow-md hover:from-emerald-900/60 transition-all flex items-start gap-4">
                                <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-500/20 text-xl border border-emerald-500/30 shadow-inner flex-shrink-0 mt-0.5">⚖️</span>
                                <div className="flex-grow text-[13.5px] text-gray-200 font-medium leading-relaxed bg-black/40 p-3.5 rounded-lg border border-white/5 shadow-inner">
                                    {rule.content}
                                </div>
                            </li>
                        ), "Không có luật lệ cốt lõi nào được thiết lập.")}
                        
                        {renderSection("Luật Tạm Thời (Trong Game)", knowledge.worldKnowledge.filter(r => r.enabled), '📜', "text-teal-400", (rule, index) => (
                            <li key={`wk-${index}`} className="p-4 bg-gradient-to-r from-teal-900/40 to-transparent border border-teal-500/40 border-l-4 border-l-teal-400 rounded-xl shadow-md hover:from-teal-900/60 transition-all flex items-start gap-4">
                                <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-teal-500/20 text-xl border border-teal-500/30 shadow-inner flex-shrink-0 mt-0.5">📌</span>
                                <div className="flex-grow text-[13.5px] text-gray-200 font-medium leading-relaxed bg-black/40 p-3.5 rounded-lg border border-white/5 shadow-inner">
                                    {rule.content}
                                </div>
                            </li>
                        ), "Không có luật tạm thời nào đang được áp dụng.")}
                        {renderSection("Địa Điểm Đã Khám Phá", knowledge.locations, '🗺️', "text-indigo-400", (item, index, color) => (
                             <li key={`location-${index}`} className="p-4 bg-gradient-to-r from-indigo-900/40 to-transparent border border-indigo-500/40 border-l-4 border-l-indigo-400 rounded-xl shadow-md hover:from-indigo-900/60 transition-all flex justify-between items-start gap-4">
                                <div className="flex-grow">
                                    <div className="flex items-center gap-3 mb-3">
                                        <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-500/20 text-lg border border-indigo-500/30 shadow-inner">📍</span>
                                        <strong className="text-indigo-100 text-lg font-bold">{item.Name || item.name || "Không rõ tên"}</strong>
                                    </div>
                                    <div className="text-[13.5px] leading-relaxed text-gray-200 bg-black/30 p-3.5 rounded-lg border border-white/5 shadow-inner">
                                        {cleanLoreDescription(item.description || item.Description)}
                                    </div>
                                </div>
                                <div className="flex-shrink-0 flex gap-2 flex-col mt-1">
                                    <button onClick={() => onEditGenericLore(item, 'locations')} className="text-[10px] uppercase font-bold tracking-wider bg-sky-600/20 hover:bg-sky-500 text-sky-300 hover:text-white px-3 py-2 rounded-lg transition-colors border border-sky-500/30" title="Sửa địa điểm">Sửa</button>
                                    <button onClick={() => onDeleteGenericLore(item, 'locations')} className="text-[10px] uppercase font-bold tracking-wider bg-red-600/20 hover:bg-red-500 text-red-400 hover:text-white px-3 py-2 rounded-lg transition-colors border border-red-500/30" title="Xóa địa điểm">Xóa</button>
                                </div>
                            </li>
                        ), "Chưa khám phá địa điểm nào.", () => onEditGenericLore({ id: crypto.randomUUID(), Name: '', Description: '' }, 'locations'))}
                        
                        {renderSection("Vật Phẩm Thế Giới (Lore)", knowledge.items, '✨', "text-cyan-400", (item, index, color) => (
                             <li key={`loreitem-${index}`} className="p-4 bg-gradient-to-r from-cyan-900/40 to-transparent border border-cyan-500/40 border-l-4 border-l-cyan-400 rounded-xl shadow-md hover:from-cyan-900/60 transition-all flex justify-between items-start gap-4">
                                <div className="flex-grow">
                                    <div className="flex items-center gap-3 mb-3">
                                        <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-cyan-500/20 text-lg border border-cyan-500/30 shadow-inner">📜</span>
                                        <strong className="text-cyan-100 text-lg font-bold">{item.Name || item.name || "Không rõ tên"}</strong>
                                    </div>
                                    <div className="text-[13.5px] leading-relaxed text-gray-200 bg-black/30 p-3.5 rounded-lg border border-white/5 shadow-inner">
                                        {cleanLoreDescription(item.description || item.Description)}
                                    </div>
                                </div>
                                <div className="flex-shrink-0 flex gap-2 flex-col mt-1">
                                    <button onClick={() => onEditGenericLore(item, 'items')} className="text-[10px] uppercase font-bold tracking-wider bg-sky-600/20 hover:bg-sky-500 text-sky-300 hover:text-white px-3 py-2 rounded-lg transition-colors border border-sky-500/30" title="Sửa Lore">Sửa</button>
                                    <button onClick={() => onDeleteGenericLore(item, 'items')} className="text-[10px] uppercase font-bold tracking-wider bg-red-600/20 hover:bg-red-500 text-red-400 hover:text-white px-3 py-2 rounded-lg transition-colors border border-red-500/30" title="Xóa Lore">Xóa</button>
                                </div>
                            </li>
                        ), "Chưa phát hiện vật phẩm đặc biệt nào trong thế giới.", () => onEditGenericLore({ id: crypto.randomUUID(), Name: '', Description: '' }, 'items'))}
                    </>
                );
            default:
                return null;
        }
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 md:p-4 z-50">
            <div className="bg-[#0B0F19] rounded-2xl shadow-2xl w-full max-w-5xl max-h-[95vh] flex flex-col border border-indigo-500/30 overflow-hidden">
                <div className="p-3 md:p-4 border-b border-white/10 bg-[#121826]">
                    <div className="flex overflow-x-auto space-x-2 bg-black/40 rounded-xl p-1.5 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                        {tabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex-1 min-w-fit whitespace-nowrap py-2.5 px-4 text-[13px] font-bold uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2 ${
                                    activeTab === tab.id
                                        ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md'
                                        : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
                                }`}
                            >
                                <span className="text-base">{tab.icon}</span>
                                <span>{tab.label}</span>
                            </button>
                        ))}
                    </div>
                    {/* THANH TÌM KIẾM NPC — dính bên dưới tabs, ngoài scroll container */}
                    {activeTab === 'interaction' && (
                        <div className="mt-3">
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-500 text-lg pointer-events-none">🔍</span>
                                <input
                                    type="text"
                                    placeholder="Tìm kiếm nhân vật..."
                                    value={npcSearchTerm}
                                    onChange={(e) => { setNpcSearchTerm(e.target.value); setNpcCurrentPage(1); }}
                                    className="w-full bg-[#161B29] text-gray-200 text-sm border border-[#2E3C56] rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:ring-2 focus:ring-sky-500/50 focus:border-sky-500 shadow-inner transition-all"
                                />
                            </div>
                        </div>
                    )}
                </div>
                
                <div className="overflow-y-auto flex-grow p-4 md:p-6 scrollbar-thin scrollbar-thumb-indigo-500/50 scrollbar-track-transparent">
                    {renderTabContent()}
                </div>
                
                <div className="p-4 border-t border-white/10 bg-[#121826]">
                    <button onClick={onClose} className="w-full bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-gray-200 font-bold uppercase tracking-widest py-3 px-4 rounded-xl transition-all shadow-md">
                        Đóng Quyển Trục
                    </button>
                </div>
            </div>
        </div>
    );
};

const QuickLoreModal = ({ loreItem, show, onClose }) => {
    if (!show || !loreItem) return null;
    let icon = 'ℹ️';
    const category = loreItem.category?.toLowerCase();
    const isNpc = category === 'npcs';

    // --- 1. PHỤC HỒI TOÀN BỘ LOGIC ICON CỦA BÁC (CÓ FIX LỖI LẶP) ---
    if (isNpc) {
        icon = '👤';
    } else if (category === 'playerstatus') {
        const typeToUse = loreItem.type || loreItem.Type;
        switch (typeToUse?.toLowerCase()) {
            case 'buff': icon = '✅'; break;
            case 'debuff': icon = '💔'; break;
            case 'injury': icon = '⚠️'; break; 
            default: icon = '💠'; break; // Kết hợp icon mặc định của bác vào đây
        }
    } else if (category === 'player_skills' || category === 'playerskills') {
        icon = '⚡';
    } else if (category === 'items' || category === 'inventory') {
        icon = '✨';
    } else if (category === 'relationships') {
        icon = '❤️';
    } else if (category === 'titles') {
        icon = '🏆';
    } else if (category === 'worldevents') {
        icon = '⚡';
    } else if (category === 'locations') {
        icon = '📍';
    }

    // --- 2. PHỤC HỒI CÁC TRƯỜNG DỮ LIỆU ĐẶC THÙ ---
    // (FIX TRÍ MẠNG V18.0.14) Đảo ngược ưu tiên: Đọc chữ thường (description) trước vì dữ liệu mới cập nhật của hệ thống cũ nằm ở đây!
    const rawDescription = loreItem.description || loreItem.Description || loreItem.Standing || "Không có mô tả chi tiết.";

    const cleanDescription = typeof cleanLoreDescription === 'function' ? cleanLoreDescription(rawDescription) : rawDescription;
    const isWorldEvent = category === 'worldevents';
    
    // (FIX LỖI CŨ) Bọc màng lọc chống JSON rác cho các biến hiển thị
    const displayDuration = extractSafeValue(loreItem.duration || loreItem.Duration, 'duration');
    const displayEffects = extractSafeValue(loreItem.effects || loreItem.Effects, 'effects');
    const displaySource = extractSafeValue(loreItem.source || loreItem.Source, 'source');

    // (v24) Tính thời gian còn lại từ remainingMs (chính xác hơn duration raw)
    const formatRemainingMs = (ms) => {
        if (ms == null || ms <= 0) return null;
        if (ms >= 86400000) {
            const days = Math.ceil(ms / 86400000);
            return `${days} ngày`;
        }
        if (ms >= 3600000) {
            const hours = Math.ceil(ms / 3600000);
            return `${hours} giờ`;
        }
        const minutes = Math.ceil(ms / 60000);
        return `${minutes} phút`;
    };
    const remainingTimeDisplay = loreItem.remainingMs != null
        ? formatRemainingMs(loreItem.remainingMs)
        : null;

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-[120]" onClick={onClose}>
            <div className="bg-[#0B0F19] rounded-[2rem] shadow-2xl w-full max-w-md border border-white/10 overflow-hidden animate-in fade-in zoom-in duration-200" onClick={(e) => e.stopPropagation()}>
                
                {/* Header Style RPG */}
                <div className="bg-gradient-to-br from-indigo-900/40 to-purple-900/40 p-6 border-b border-white/5">
                    <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-center text-2xl shadow-inner">
                            {icon}
                        </div>
                        <div>
                            <h4 className="text-xl font-black text-white tracking-tight">
                                {processNarration(String(loreItem.Name || loreItem.NPC || loreItem.name || loreItem.title || "Không rõ tên"))} 
                                {(loreItem.level || loreItem.Level) && <span className="ml-2 text-cyan-400 opacity-80 text-sm">({String(loreItem.level || loreItem.Level)})</span>}
                            </h4>
                            <p className="text-[10px] font-bold text-cyan-400 uppercase tracking-[0.2em]">{isNpc ? 'Hồ sơ nhân vật' : 'Thông tin thực thể'}</p>
                            {isNpc && (
                                <div className="mt-1 flex flex-wrap gap-2 text-[12px] items-center">
                                    <span className={`px-2 py-0.5 rounded-md ${loreItem.Age ? 'text-gray-300 bg-black/30' : 'text-gray-500 bg-black/10 italic'}`}>🎂 {loreItem.Age ? String(loreItem.Age) : '?'}</span>
                                    <span className={`px-2 py-0.5 rounded-md ${loreItem.HeightCm ? 'text-gray-300 bg-black/30' : 'text-gray-500 bg-black/10 italic'}`}>🧍 {loreItem.HeightCm ? `${String(loreItem.HeightCm)}cm` : '?'}</span>
                                    <span className={`px-2 py-0.5 rounded-md ${loreItem.Occupation ? 'text-gray-300 bg-black/30' : 'text-gray-500 bg-black/10 italic'}`}>💼 {loreItem.Occupation ? String(loreItem.Occupation) : '?'}</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto scrollbar-thin">
                    {/* Mô tả chi tiết — chỉ hiện nếu có nội dung thực sự */}
                    {!isWorldEvent && cleanDescription && cleanDescription !== 'Không có mô tả chi tiết.' && (
                        <div className="bg-[#161B29]/50 p-4 rounded-2xl border border-white/5 shadow-inner">
                            <h5 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2">Chi tiết:</h5>
                            <p className="text-[13.5px] text-gray-300 leading-relaxed italic whitespace-pre-line">
                                "{processNarration(String(cleanDescription))}"
                            </p>
                        </div>
                    )}

                    {/* HIỂN THỊ RPG PSYCHE NẾU LÀ NPC */}
                    {isNpc && (
                        <div className="grid grid-cols-1 gap-3">
                            <div className="bg-rose-500/5 p-3 rounded-xl border border-rose-500/20">
                                <h5 className="text-[9px] font-bold text-rose-400 uppercase mb-1 flex items-center gap-1.5">🩸 Bản Ngã:</h5>
                                <p className="text-[12.5px] font-bold text-rose-100">{processNarration(loreItem.TrueEgo || loreItem.Personality || "Ẩn giấu")}</p>
                            </div>
                            <div className="bg-sky-500/5 p-3 rounded-xl border border-sky-500/20">
                                <h5 className="text-[9px] font-bold text-sky-400 uppercase mb-1 flex items-center gap-1.5">🎭 Vỏ Bọc:</h5>
                                <p className="text-[12.5px] font-bold text-sky-100">{processNarration(loreItem.Persona || "Tự nhiên")}</p>
                            </div>
                            {loreItem.StateOfMind && (
                                <div className="bg-amber-500/5 p-3 rounded-xl border border-amber-500/20">
                                    <h5 className="text-[9px] font-bold text-amber-400 uppercase mb-1 flex items-center gap-1.5">⚡ Tâm lý hiện tại:</h5>
                                    <p className="text-[12.5px] text-amber-100 italic">{processNarration(loreItem.StateOfMind)}</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* HIỂN THỊ CÁC THÔNG SỐ KHÁC (ĐÃ ĐỘ LẠI GIAO DIỆN RPG) */}
                    <div className="space-y-3">
                        
                        {/* 1. Giao diện riêng cho DANH HIỆU */}
                        {category === 'titles' && (
                            <div className="grid grid-cols-2 gap-3 pt-2">
                                {loreItem.Scope && (
                                    <div className="bg-indigo-900/20 p-2.5 rounded-xl border border-indigo-500/20">
                                        <h5 className="text-[9px] font-bold text-indigo-400 uppercase mb-1">📍 Khu vực:</h5>
                                        <p className="text-[12px] font-bold text-indigo-100">{String(loreItem.Scope)}</p>
                                    </div>
                                )}
                                {loreItem.Faction && (
                                    <div className="bg-rose-900/20 p-2.5 rounded-xl border border-rose-500/20">
                                        <h5 className="text-[9px] font-bold text-rose-400 uppercase mb-1">🛡️ Phe phái:</h5>
                                        <p className="text-[12px] font-bold text-rose-100">{String(loreItem.Faction)}</p>
                                    </div>
                                )}
                                {loreItem.Tone && (
                                    <div className="bg-amber-900/20 p-2.5 rounded-xl border border-amber-500/20 col-span-2">
                                        <h5 className="text-[9px] font-bold text-amber-400 uppercase mb-1">🎭 Sắc thái:</h5>
                                        <p className="text-[12px] font-bold text-amber-100">{String(loreItem.Tone)}</p>
                                    </div>
                                )}
                                {loreItem.Effect && (
                                    <div className="bg-black/40 p-3 rounded-xl border border-white/10 col-span-2 shadow-inner">
                                        <h5 className="text-[9px] font-bold text-gray-400 uppercase mb-1">⚡ Tác dụng thực tế:</h5>
                                        <p className="text-[12.5px] text-gray-200 leading-relaxed">{String(loreItem.Effect)}</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 2. Giao diện riêng cho TRẠNG THÁI */}
                        {category === 'playerstatus' && (
                            <div className="grid grid-cols-1 gap-3 pt-2">
                                {displayEffects && (
                                    <div className="bg-blue-900/10 p-3 rounded-xl border border-blue-500/30 border-l-4 border-l-blue-500 shadow-inner">
                                        <h5 className="text-[10px] font-bold text-blue-400 uppercase mb-1 flex items-center gap-1.5"><span>⚡</span> Ảnh Hưởng:</h5>
                                        <p className="text-[13px] text-blue-100 font-medium leading-relaxed">{String(displayEffects)}</p>
                                    </div>
                                )}
                                <div className="flex gap-3">
                                    <div className={`flex-1 p-2.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 ${remainingTimeDisplay ? 'bg-cyan-900/20 border-cyan-500/30' : 'bg-black/40 border-white/5'}`}>
                                        <span className={`text-[9px] uppercase font-bold ${remainingTimeDisplay ? 'text-cyan-500' : 'text-gray-500'}`}>⏳ {remainingTimeDisplay ? 'Còn lại' : 'Thời hạn'}</span>
                                        <span className={`text-sm font-black text-center ${remainingTimeDisplay ? 'text-cyan-200' : 'text-gray-200'}`}>
                                            {remainingTimeDisplay || (displayDuration ? String(displayDuration) : 'Vô hạn')}
                                        </span>
                                        {remainingTimeDisplay && displayDuration && (
                                            <span className="text-[9px] text-gray-500 italic">(gốc: {String(displayDuration)})</span>
                                        )}
                                    </div>
                                    <div className="flex-1 bg-black/40 p-2.5 rounded-xl border border-white/5 flex flex-col items-center justify-center text-center">
                                        <span className="text-gray-500 text-[9px] uppercase font-bold mb-0.5">🎯 Nguồn gốc</span>
                                        <span className="text-gray-300 text-xs italic line-clamp-2 leading-tight">{displaySource ? String(displaySource) : 'Không rõ'}</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* 3. Giao diện riêng cho KỸ NĂNG */}
                        {(category === 'playerskills' || category === 'npcskills' || category === 'player_skills') && (
                            <div className="grid grid-cols-2 gap-3 pt-2">
                                {(loreItem.Tier || loreItem.tier) && (
                                    <div className="bg-purple-900/20 p-2.5 rounded-xl border border-purple-500/20 shadow-inner">
                                        <h5 className="text-[9px] font-bold text-purple-400 uppercase mb-1">🔸 Bậc:</h5>
                                        <p className="text-[12px] font-bold text-purple-100">{String(loreItem.Tier || loreItem.tier)}</p>
                                    </div>
                                )}
                                {(loreItem.Type || loreItem.type) && (
                                    <div className="bg-sky-900/20 p-2.5 rounded-xl border border-sky-500/20 shadow-inner">
                                        <h5 className="text-[9px] font-bold text-sky-400 uppercase mb-1">🔹 Hệ:</h5>
                                        <p className="text-[12px] font-bold text-sky-100">{String(loreItem.Type || loreItem.type)}</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 4. Giao diện riêng cho SỰ KIỆN THẾ GIỚI */}
                        {category === 'worldevents' && (() => {
                            // Hàm viết hoa chữ đầu
    const capitalizeFirst = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

    // Dịch trạng thái (chuẩn hóa các giá trị lạ)
    const normalizeStatus = (s) => {
        if (!s) return 'Chưa rõ';
        // Xóa pattern đếm ngược nếu AI lỡ nhúng vào status
        let cleaned = s.trim().replace(/(Còn|Đếm ngược)\s+\d+(?:\.\d+)?\s*(ngày|giờ|phút|days|hours)/gi, '').trim();
        if (!cleaned) return 'Đang diễn ra'; // nếu status chỉ là countdown → fallback
        const lower = cleaned.toLowerCase();
        const map = {
            'ongoing': 'Đang diễn ra', 'resolved': 'Đã kết thúc',
            'escalating': 'Đang leo thang', 'escalated': 'Đã leo thang',
            'suppressed': 'Bị dập tắt', 'altered': 'Đã biến đổi',
            'pending': 'Sắp diễn ra', 'active': 'Đang hoạt động',
            'inactive': 'Tạm lắng', 'completed': 'Hoàn thành',
            'failed': 'Thất bại', 'critical': 'Nguy cấp',
            'stable': 'Ổn định', 'unknown': 'Chưa rõ',
            'interlude': 'Chuyển cảnh', 'paused': 'Tạm dừng',
            'dormant': 'Ngủ yên', 'rising': 'Đang trỗi dậy',
            'declining': 'Đang suy tàn', 'ended': 'Đã kết thúc',
            'heating up': 'Đang leo thang', 'warming up': 'Đang leo thang',
            'getting hot': 'Đang leo thang', 'hotting up': 'Đang leo thang',
            'đang nóng dần': 'Đang leo thang', 'đang triển khai': 'Đang diễn ra',
            'triển khai': 'Đang diễn ra', 'leo thang': 'Đang leo thang',
            'hoàn thành': 'Hoàn thành', 'kết thúc': 'Đã kết thúc',
            'lịch sử': 'Đã kết thúc (Lịch sử)',
            // Thêm các pattern đếm ngược bị nhầm vào status
            'đang đếm ngược': 'Sắp diễn ra', 'countdown': 'Sắp diễn ra',
            'đang chờ': 'Sắp diễn ra', 'chưa bắt đầu': 'Sắp diễn ra',
        };
        return capitalizeFirst(map[lower] || cleaned);
    };

    const status = normalizeStatus(loreItem.status || loreItem.Status);
    // Ưu tiên macroOutcome, nếu không có thì lấy outcome cũ
    // macroOutcome = tác động xã hội/thế giới diện rộng (không nhắc tên NVC)
    // microOutcome = tác động trực tiếp lên NVC/NPC
    // Nếu chỉ có outcome cũ (chưa phân tách), dùng làm macroOutcome
    const hasSeparateOutcomes = !!(loreItem.macroOutcome || loreItem.MacroOutcome || loreItem.microOutcome || loreItem.MicroOutcome);
    const macroOutcome = loreItem.macroOutcome || loreItem.MacroOutcome || (!hasSeparateOutcomes ? (loreItem.outcome || loreItem.Outcome) : '') || '';
    const microOutcome = loreItem.microOutcome || loreItem.MicroOutcome || '';
    const faction = loreItem.faction || loreItem.Faction;
    const location = loreItem.location || loreItem.Location;
    const scale = loreItem.scale || loreItem.Scale;

    // Lấy description từ loreItem
    const eventDescription = loreItem.description || loreItem.Description || loreItem.details || loreItem.Details || null;

    return (
        <div className="grid grid-cols-1 gap-3 pt-2">
            {/* Chi tiết — mô tả sự kiện là gì */}
            {eventDescription && (
                <div className="bg-gray-800/50 p-3 rounded-xl border border-gray-600/30 border-l-4 border-l-gray-400">
                    <h5 className="text-[10px] font-bold text-gray-400 uppercase mb-1 flex items-center gap-1.5">📋 Chi Tiết:</h5>
                    <p className="text-[13px] text-gray-200 font-medium leading-relaxed">{eventDescription}</p>
                </div>
            )}
            {status && (
                <div className="bg-amber-900/10 p-3 rounded-xl border border-amber-500/30 border-l-4 border-l-amber-500">
                    <h5 className="text-[10px] font-bold text-amber-400 uppercase mb-1 flex items-center gap-1.5">📡 Trạng Thái:</h5>
                    <p className="text-[13px] text-amber-100 font-medium leading-relaxed">{capitalizeFirst(status)}</p>
                </div>
            )}
            {/* Hệ quả vĩ mô - tác động xã hội/thế giới diện rộng */}
            {macroOutcome && (
                <div className="bg-blue-900/10 p-3 rounded-xl border border-blue-500/30 border-l-4 border-l-blue-500">
                    <h5 className="text-[10px] font-bold text-blue-400 uppercase mb-1 flex items-center gap-1.5">
                        🌍 Hệ Quả Vĩ Mô
                        <span className="text-[9px] font-normal opacity-50 normal-case ml-1">(xã hội / thế giới)</span>
                    </h5>
                    <p className="text-[13px] text-blue-100 font-medium leading-relaxed">{macroOutcome}</p>
                </div>
            )}
            {/* Hệ quả vi mô - BẮT BUỘC phải hiển thị */}
            <div className="bg-purple-900/10 p-3 rounded-xl border border-purple-500/30 border-l-4 border-l-purple-500">
                <h5 className="text-[10px] font-bold text-purple-400 uppercase mb-1 flex items-center gap-1.5">
                    🔍 Hệ Quả Vi Mô
                    <span className="text-[9px] font-normal opacity-50 normal-case ml-1">(tác động lên nhân vật)</span>
                </h5>
                <p className="text-[13px] text-purple-100 font-medium leading-relaxed">
                    {microOutcome || 'Chưa có hệ quả vi mô được ghi nhận.'}
                </p>
            </div>
            {/* Thời gian còn lại — 3 chế độ thông minh */}
            {(() => {
                const statusLower = (loreItem.status || '').toLowerCase();
                const isOngoing = ['đang diễn ra','leo thang','đang leo thang','nguy cấp','đang hoạt động','bị vỡ','đang trỗi dậy','đang ủ mưu','đang lan truyền'].some(s => statusLower.includes(s));
                const isUpcoming = ['sắp diễn ra','đang chờ','chuẩn bị','đang đếm ngược','chưa bắt đầu'].some(s => statusLower.includes(s));
                const isEnded = ['đã kết thúc','đã giải quyết','hoàn thành','thất bại','bị dập tắt','lịch sử','resolved','completed'].some(s => statusLower.includes(s));

                // Trường hợp 3: Sự kiện kết thúc theo điều kiện (không có deadline_days số, hoặc status đặc biệt)
                // VD: "Khe nứt bị vỡ" → điều kiện là tiêu diệt Boss
                // Phát hiện khi: không có deadline_days hợp lệ, trạng thái đang diễn ra, microOutcome có thông tin điều kiện
                const hasDeadlineDays = loreItem.deadline_days != null && !isNaN(parseFloat(loreItem.deadline_days));
                
                // Tìm điều kiện kết thúc trong microOutcome hoặc status
                const conditionKeywords = ['tiêu diệt','giết','đóng lại','hết','kết thúc khi','điều kiện','boss','trùm','ngăn chặn','giải quyết'];
                const microText = (loreItem.microOutcome || loreItem.MicroOutcome || '').toLowerCase();
                const macroText = (loreItem.macroOutcome || loreItem.MacroOutcome || loreItem.outcome || '').toLowerCase();
                const hasConditionTermination = conditionKeywords.some(k => microText.includes(k) || macroText.includes(k) || statusLower.includes(k));

                if (isEnded) return null; // Sự kiện đã kết thúc, không cần hiển thị

                // Trường hợp điều kiện kết thúc (không có deadline số)
                if (!hasDeadlineDays && isOngoing && hasConditionTermination) {
                    // Lấy điều kiện từ microOutcome nếu có
                    const conditionText = loreItem.microOutcome || loreItem.MicroOutcome || status;
                    return (
                        <div className="bg-rose-900/10 p-3 rounded-xl border border-rose-500/30 border-l-4 border-l-rose-500">
                            <h5 className="text-[10px] font-bold text-rose-400 uppercase mb-1 flex items-center gap-1.5">
                                🎯 Điều Kiện Kết Thúc:
                            </h5>
                            <p className="text-[13px] text-rose-100 font-medium leading-relaxed">{conditionText}</p>
                        </div>
                    );
                }

                if (!hasDeadlineDays) return null;

                const d = parseFloat(loreItem.deadline_days);
                let timeStr = '';
                if (d <= 0) timeStr = 'Đã đến lúc!';
                else if (d < 1/24) timeStr = `Còn ${Math.round(d*24*60)} phút`;
                else if (d < 1) { const h=Math.floor(d*24),m=Math.round((d*24-h)*60); timeStr = m>0?`Còn ${h} giờ ${m} phút`:`Còn ${h} giờ`; }
                else { const days=Math.floor(d),h=Math.round((d-days)*24); timeStr = h>0?`Còn ${days} ngày ${h} giờ`:`Còn ${days} ngày`; }

                // Trường hợp 1: Sự kiện chưa diễn ra
                if (isUpcoming || (!isOngoing && !isEnded)) {
                    return (
                        <div className="bg-sky-900/10 p-3 rounded-xl border border-sky-500/30 border-l-4 border-l-sky-500">
                            <h5 className="text-[10px] font-bold text-sky-400 uppercase mb-1 flex items-center gap-1.5">
                                📅 Sự Kiện Sẽ Xảy Ra:
                            </h5>
                            <p className="text-[14px] text-sky-100 font-black tracking-wide">{timeStr}</p>
                            {d <= 1 && d > 0 && (
                                <p className="text-[10px] text-sky-400/70 mt-0.5 animate-pulse">⚠️ Sắp diễn ra!</p>
                            )}
                        </div>
                    );
                }

                // Trường hợp 2: Sự kiện đang diễn ra
                return (
                    <div className="bg-orange-900/10 p-3 rounded-xl border border-orange-500/30 border-l-4 border-l-orange-500">
                        <h5 className="text-[10px] font-bold text-orange-400 uppercase mb-1 flex items-center gap-1.5">
                            ⏳ Thời Gian Còn Lại:
                        </h5>
                        <p className="text-[14px] text-orange-100 font-black tracking-wide">{timeStr}</p>
                        {d <= 1 && d > 0 && (
                            <p className="text-[10px] text-red-400/70 mt-0.5 animate-pulse">⚠️ Sắp kết thúc!</p>
                        )}
                    </div>
                );
            })()}

            {/* Thông tin phụ */}
            <div className="grid grid-cols-2 gap-3">
                {faction && (
                    <div className="bg-rose-900/20 p-2.5 rounded-xl border border-rose-500/20">
                        <h5 className="text-[9px] font-bold text-rose-400 uppercase mb-1">🛡️ Phe Liên Quan:</h5>
                        <p className="text-[12px] font-bold text-rose-100">{faction}</p>
                    </div>
                )}
                {location && (
                    <div className="bg-teal-900/20 p-2.5 rounded-xl border border-teal-500/20">
                        <h5 className="text-[9px] font-bold text-teal-400 uppercase mb-1">📍 Địa Điểm:</h5>
                        <p className="text-[12px] font-bold text-teal-100">{location}</p>
                    </div>
                )}
                {scale && (
                    <div className="bg-purple-900/20 p-2.5 rounded-xl border border-purple-500/20 col-span-2">
                        <h5 className="text-[9px] font-bold text-purple-400 uppercase mb-1">🌐 Quy Mô:</h5>
                        <p className="text-[12px] font-bold text-purple-100">{scale}</p>
                    </div>
                )}
            </div>
        </div>
    );
})()}

                        {/* 5. Các trường chung (Thiên phú, Tính cách) */}
                        {!isNpc && loreItem.Personality && <p className="text-xs text-gray-300 bg-black/30 p-2 rounded-lg"><strong>Tính cách:</strong> {String(loreItem.Personality)}</p>}
                        {loreItem.Talent && <div className="bg-cyan-900/10 p-3 rounded-xl border border-cyan-500/20"><h5 className="text-[9px] font-bold text-cyan-400 uppercase mb-1">🌟 Thiên phú:</h5><p className="text-[12.5px] text-cyan-100 font-medium">{String(loreItem.Talent)}</p></div>}
                    </div>
                </div> {/* <--- ĐÂY LÀ CÁI THẺ </div> MÀ TÔI ĂN BỚT CỦA BÁC */}

                <button onClick={onClose} className="w-full bg-white/5 hover:bg-white/10 py-5 text-[10px] font-black uppercase tracking-[0.4em] text-gray-500 transition-all border-t border-white/5">
                    Đóng Quyển Trục
                </button>
            </div>
        </div>
    );
};

const SuggestedActionsModal = ({ show, suggestions, onSelect, onClose, isLoading }) => {
    if (!show) return null;
    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[90]">
            <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-md border border-purple-500/30">
                <h3 className="text-lg font-bold text-purple-400 mb-4 flex items-center uppercase tracking-wide">
                    <span className="mr-2">💡</span> Gợi Ý Hành Động
                </h3>
                {isLoading ? (
                    <div className="flex flex-col justify-center items-center py-8">
                        <div className="w-8 h-8 border-4 border-t-transparent border-purple-400 rounded-full animate-spin"></div>
                        <p className="mt-3 text-xs tracking-widest text-purple-300/80 uppercase font-semibold">AI đang suy nghĩ...</p>
                    </div>
                ) : suggestions.length > 0 ? (
                    <ul className="space-y-2 max-h-60 overflow-y-auto scrollbar-thin scrollbar-thumb-purple-500/50 scrollbar-track-transparent">
                        {suggestions.map((suggestion, index) => (
                            <li key={index}>
                                <button onClick={() => { onSelect(suggestion); onClose(); }} className="w-full text-left p-3.5 bg-[#161B29] border border-[#2E3C56] hover:border-purple-500/50 hover:bg-[#1D2438] rounded-xl text-slate-200 transition-all shadow-sm">
                                    {suggestion}
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-gray-500 font-medium text-center py-6">Không có gợi ý nào được tạo ra lúc này.</p>
                )}
                <button onClick={onClose} className="mt-4 w-full bg-[#1A233A] hover:bg-[#232F4C] text-white font-bold py-3 px-4 rounded-xl transition-all border border-white/5 shadow-md uppercase tracking-widest text-sm">
                    Đóng
                </button>
            </div>
        </div>
    );
};

const AuditRadarModal = ({ show, onClose, onScan, isAuditing }) => {
    const [targets, setTargets] = useState({
        inventory: false,
        skills: false,
        status: false,
        npc: false,
        world: false,
        titles: false
    });

    if (!show) return null;

    const handleToggle = (key) => setTargets(prev => ({ ...prev, [key]: !prev[key] }));
    const hasSelection = Object.values(targets).some(v => v);

    const handleScanClick = () => {
        const selectedKeys = Object.keys(targets).filter(k => targets[k]);
        onScan(selectedKeys);
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[100]">
            <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-md border border-teal-500/50">
                <h3 className="text-xl font-bold text-teal-400 mb-2 flex items-center gap-2">
                    <span className="animate-pulse">📡</span> Radar Quét Lỗi AI
                </h3>
                <p className="text-sm text-teal-100/70 mb-5 leading-relaxed">
                    Nghi ngờ AI quên cập nhật dữ liệu ở lượt trước? Hãy chọn các mục bên dưới để ép AI "ói" thẻ lệnh ra mà không làm lỡ lượt chơi.
                </p>

                <div className="space-y-3 mb-6">
                    <label className="flex items-center gap-3 p-3 bg-[#161B29] rounded-xl border border-[#2E3C56] cursor-pointer hover:border-teal-500/50 transition-colors">
                        <input type="checkbox" checked={targets.inventory} onChange={() => handleToggle('inventory')} className="w-5 h-5 rounded border-gray-500 text-teal-500 focus:ring-teal-500 bg-gray-800" />
                        <div><span className="font-bold text-orange-400">🎒 Balo / Vật phẩm</span><p className="text-xs text-gray-500">Quên nhặt đồ, tiêu hao đồ.</p></div>
                    </label>
                    <label className="flex items-center gap-3 p-3 bg-[#161B29] rounded-xl border border-[#2E3C56] cursor-pointer hover:border-teal-500/50 transition-colors">
                        <input type="checkbox" checked={targets.skills} onChange={() => handleToggle('skills')} className="w-5 h-5 rounded border-gray-500 text-teal-500 focus:ring-teal-500 bg-gray-800" />
                        <div><span className="font-bold text-yellow-400">⚡ Kỹ Năng / Tu Vi</span><p className="text-xs text-gray-500">Quên cập nhật thăng cấp, học chiêu mới.</p></div>
                    </label>
                    <label className="flex items-center gap-3 p-3 bg-[#161B29] rounded-xl border border-[#2E3C56] cursor-pointer hover:border-teal-500/50 transition-colors">
                        <input type="checkbox" checked={targets.status} onChange={() => handleToggle('status')} className="w-5 h-5 rounded border-gray-500 text-teal-500 focus:ring-teal-500 bg-gray-800" />
                        <div><span className="font-bold text-blue-400">💠 Trạng Thái (Buff/Debuff)</span><p className="text-xs text-gray-500">Quên báo chấn thương, trúng độc, giải trừ.</p></div>
                    </label>
                    <label className="flex items-center gap-3 p-3 bg-[#161B29] rounded-xl border border-[#2E3C56] cursor-pointer hover:border-teal-500/50 transition-colors">
                        <input type="checkbox" checked={targets.npc} onChange={() => handleToggle('npc')} className="w-5 h-5 rounded border-gray-500 text-teal-500 focus:ring-teal-500 bg-gray-800" />
                        <div><span className="font-bold text-pink-400">🗣️ Nhân Vật (NPC)</span><p className="text-xs text-gray-500">Quên ghi nhớ tình cảm, gặp người mới.</p></div>
                    </label>
                    <label className="flex items-center gap-3 p-3 bg-[#161B29] rounded-xl border border-[#2E3C56] cursor-pointer hover:border-teal-500/50 transition-colors">
                        <input type="checkbox" checked={targets.world} onChange={() => handleToggle('world')} className="w-5 h-5 rounded border-gray-500 text-teal-500 focus:ring-teal-500 bg-gray-800" />
                        <div><span className="font-bold text-indigo-400">🌍 Thế Giới / Địa Điểm</span><p className="text-xs text-gray-500">Quên lưu địa danh mới, sự kiện ngầm.</p></div>
                    </label>
                    <label className="flex items-center gap-3 p-3 bg-[#161B29] rounded-xl border border-[#2E3C56] cursor-pointer hover:border-teal-500/50 transition-colors">
                        <input type="checkbox" checked={targets.titles} onChange={() => handleToggle('titles')} className="w-5 h-5 rounded border-gray-500 text-yellow-500 focus:ring-yellow-500 bg-gray-800" />
                        <div><span className="font-bold text-yellow-500">🏆 Danh Hiệu / Uy Danh</span><p className="text-xs text-gray-500">Quên phong hiệu khi làm việc lớn.</p></div>
                    </label>
                </div>

                <div className="flex gap-3">
                    <button onClick={onClose} className="flex-1 bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-gray-200 font-bold py-3 rounded-xl shadow-md transition-colors text-sm">
                        Đóng
                    </button>
                    <button 
                        onClick={handleScanClick} 
                        disabled={isAuditing || !hasSelection}
                        className="flex-1 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-bold py-3 rounded-xl shadow-lg transition-all disabled:opacity-50 disabled:grayscale flex items-center justify-center gap-2 text-sm"
                    >
                        {isAuditing ? <span className="w-4 h-4 border-2 border-t-transparent border-white rounded-full animate-spin"></span> : '📡'}
                        Quét Bắt Buộc
                    </button>
                </div>
            </div>
        </div>
    );
};

const StoryItem = React.memo(({ item, formatStoryText, fontSize, lightMode, onEdit, storyIndex }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [editContent, setEditContent] = useState('');

    useEffect(() => {
        if (isEditing) setEditContent(item.content);
    }, [isEditing, item.content]);

    const handleSave = () => {
        if (editContent.trim() !== item.content.trim()) {
            onEdit(item.id, editContent);
        }
        setIsEditing(false);
    };

    if (item.type === 'story') {
        return (
            <div className={`mb-7 prose max-w-none ${lightMode ? '' : 'prose-invert'} relative group`}>
                 {!isEditing && (
                    <button 
                        onClick={() => setIsEditing(true)}
                        className="absolute -top-3 -right-3 opacity-0 group-hover:opacity-100 transition-opacity bg-indigo-600/80 hover:bg-indigo-500 text-white p-1.5 rounded-lg shadow-md z-10 text-xs flex items-center gap-1"
                        title="Chỉnh sửa để tẩy não AI"
                    >
                        ✏️ <span className="hidden md:inline">Sửa Lỗi AI</span>
                    </button>
                )}
                {isEditing ? (
                    <div className="w-full flex flex-col gap-2 relative z-20 bg-[#0B0F19] p-3 rounded-xl border border-indigo-500/50 shadow-[0_0_30px_rgba(99,102,241,0.2)]">
                        <div className="flex justify-between items-center mb-1 border-b border-indigo-500/30 pb-2">
                            <span className="text-[10px] uppercase font-bold text-indigo-400 tracking-wider flex items-center gap-1.5"><span className="animate-pulse">🧠</span> Chỉnh sửa Bộ nhớ AI</span>
                            <div className="flex gap-2">
                                <button onClick={() => setIsEditing(false)} className="text-[10px] bg-gray-600 hover:bg-gray-500 text-white px-3 py-1.5 rounded-lg font-bold">Hủy</button>
                                <button onClick={handleSave} className="text-[10px] bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-bold shadow-md">Lưu & Tẩy Não</button>
                            </div>
                        </div>
                        <textarea 
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className="w-full bg-[#161B29] text-gray-200 p-3 rounded-lg border border-[#2E3C56] focus:border-indigo-500 focus:outline-none min-h-[150px] text-sm leading-relaxed"
                        />
                    </div>
                ) : (
                    <div className={`${lightMode ? 'text-gray-800' : 'text-slate-300'} tracking-wide transition-all duration-300`} style={{ fontSize: `${fontSize}px`, lineHeight: 1.8 }}>
                        {formatStoryText(item.content)}
                    </div>
                )}
            </div>
        );
    }

    if (item.type === 'user_choice' || item.type === 'user_custom_action') {
        return (
            <div className="mb-6 flex justify-end w-full relative group">
                <div className={`max-w-[85%] sm:max-w-[75%] backdrop-blur-sm border rounded-[20px] rounded-tr-sm p-4 shadow-[0_5px_20px_rgba(0,0,0,0.3)] relative ${lightMode ? 'bg-indigo-50 border-indigo-200' : 'bg-gradient-to-br from-[#16213E]/80 to-[#0F172A]/80 border-indigo-500/20'}`}>
                    <div className="absolute top-0 right-0 w-2 h-2 bg-indigo-500/50 rounded-full blur-[4px]"></div>
                    {!isEditing && (
                        <button 
                            onClick={() => setIsEditing(true)}
                            className="absolute -top-3 -left-3 opacity-0 group-hover:opacity-100 transition-opacity bg-indigo-600/80 hover:bg-indigo-500 text-white p-1.5 rounded-lg shadow-md z-10 text-xs"
                            title="Sửa hành động"
                        >
                            ✏️
                        </button>
                    )}
                    <p className={`text-[10px] font-bold uppercase tracking-widest mb-1.5 flex items-center gap-1.5 ${lightMode ? 'text-indigo-600' : 'text-indigo-400/80'}`}>
                        {item.type === 'user_choice' ? <><span className="text-xs">⚖️</span> Lựa chọn của ngươi</> : <><span className="text-xs">✍️</span> Ý định của ngươi</>}
                    </p>
                    
                    {isEditing ? (
                        <div className="flex flex-col gap-2 mt-2">
                             <textarea 
                                value={editContent}
                                onChange={(e) => setEditContent(e.target.value)}
                                className="w-full bg-black/40 text-gray-200 p-2 rounded-lg border border-indigo-500/30 focus:border-indigo-500 focus:outline-none text-sm"
                                rows="3"
                            />
                            <div className="flex justify-end gap-2">
                                <button onClick={() => setIsEditing(false)} className="text-[10px] bg-gray-600 hover:bg-gray-500 text-white px-3 py-1.5 rounded-lg font-bold">Hủy</button>
                                <button onClick={handleSave} className="text-[10px] bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-bold shadow-md">Lưu</button>
                            </div>
                        </div>
                    ) : (
                        <div className={`${lightMode ? 'text-indigo-900' : 'text-indigo-100'} font-medium leading-relaxed transition-all duration-300`} style={{ fontSize: `${Math.max(12, fontSize - 1)}px` }}>
                            {formatStoryText(item.content)}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div id={`story-item-${storyIndex}`} className="mb-6 flex justify-center w-full">
            <div className={`inline-flex flex-col items-center border rounded-2xl py-2 px-4 max-w-[90%] ${lightMode ? 'bg-orange-50 border-orange-300' : 'bg-[#2A1515]/40 border-orange-500/20'}`}>
                <p className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${lightMode ? 'text-orange-600' : 'text-orange-500/70'}`}>Hệ thống</p>
                <div className={`italic text-center transition-all duration-300 ${lightMode ? 'text-orange-800' : 'text-orange-200/80'}`} style={{ fontSize: `${Math.max(10, fontSize - 3)}px` }}>
                    {formatStoryText(item.content)}
                </div>
            </div>
        </div>
    );
});

// ================== TIMELINE MODAL ==================
const TIMELINE_CACHE_KEY = 'timeline_ai_summaries_v1';

const TimelineModal = ({ show, onClose, storyHistory, worldEvents, onJumpToStoryIndex, fetchAiSummary, aiSummaries, setAiSummaries }) => {
    if (!show) return null;

    const [isAutoSummarizing, setIsAutoSummarizing] = React.useState(false);

    // Tự động tóm tắt các mốc chưa có khi mở modal
    React.useEffect(() => {
        if (!fetchAiSummary) return;
        const runAutoSummary = async () => {
            const points = [];
            for (let i = 0; i < storyHistory.length; i++) {
                const item = storyHistory[i];
                if (item.type !== 'story') continue;
                const hm = item.content.match(/\[SCENE_HEADER:\s*([^\]]+)\]/i);
                if (!hm) continue;
                const hd = parseKeyValueString(hm[1]);
                const key = `${hd.Date || ''}_${hd.Time || ''}_${i}`;
                if (aiSummaries[key]) continue; // đã có — bỏ qua
                points.push({ i, key, content: item.content });
            }
            if (points.length === 0) return;

            setIsAutoSummarizing(true);
            try {
                const chunks = points.map((p, idx) => {
                    const clean = p.content
                        .replace(/\[SCENE_HEADER:[^\]]*\]/gi, '')
                        .replace(/\[[A-Z_]+:[^\]]*\]/g, '')
                        .replace(/\*\*[^*]*\*\*/g, '')
                        .trim()
                        .slice(0, 600);
                    return `[MỐC ${idx + 1}]\n${clean}`;
                });

                const batchPrompt = `Bạn là biên tập viên tóm tắt nội dung cho một game nhập vai tiếng Việt.
Dưới đây là ${chunks.length} đoạn truyện. Với MỖI đoạn, hãy viết tóm tắt TỐI ĐA 3 CÂU theo thứ tự ưu tiên:
- Câu 1 (bắt buộc): Sự việc/hành động chính đã xảy ra — ai làm gì, kết quả tức thời là gì
- Câu 2 (nếu có): Cảm xúc quan trọng, quyết định then chốt, hoặc lời thoại đắt giá
- Câu 3 (nếu có): Hệ quả, tình huống kết thúc đoạn, hoặc điều bất ngờ xảy ra

QUY TẮC CỨNG:
- KHÔNG mô tả thời tiết, khung cảnh, ngoại hình
- KHÔNG bắt đầu bằng "Đoạn truyện", "Nhân vật", "Trong đoạn"
- Nếu đoạn ngắn hoặc ít sự kiện: 1-2 câu là đủ

ĐỊNH DẠNG TRẢ VỀ (BẮT BUỘC, không giải thích thêm):
[MỐC 1]: <tóm tắt>
[MỐC 2]: <tóm tắt>
...

${chunks.join('\n\n---\n\n')}`;

                const result = await fetchAiSummary(batchPrompt);
                if (result) {
                    const newSummaries = {};
                    points.forEach((p, idx) => {
                        const match = result.match(new RegExp(`\\[MỐC ${idx + 1}\\]:\\s*(.+)`));
                        if (match) newSummaries[p.key] = match[1].trim();
                    });
                    setAiSummaries(prev => ({ ...prev, ...newSummaries }));
                }
            } catch(e) { console.error('Auto summary error:', e); }
            finally { setIsAutoSummarizing(false); }
        };
        runAutoSummary();
    }, [show, storyHistory.length]); // chạy lại khi có lượt mới

    const generateAiSummary = async (point) => {
        if (!fetchAiSummary) return;
        const key = `${point.date}_${point.time}_${point.index}`;
        if (aiSummaries[key]) return;
        try {
            const raw = storyHistory[point.index]?.content || '';
            const clean = raw.replace(/\[[A-Z_]+:[^\]]*\]/g, '').replace(/\*\*[^*]*\*\*/g, '').trim();
            const prompt = `Tóm tắt đoạn truyện tiếng Việt sau trong tối đa 3 câu:\n- Câu 1: Hành động/sự việc chính (ai làm gì, kết quả ra sao)\n- Câu 2: Cảm xúc/quyết định quan trọng (nếu có)\n- Câu 3: Hệ quả hoặc tình huống kết thúc (nếu có)\nKHÔNG mô tả thời tiết hay khung cảnh. Chỉ trả về các câu tóm tắt, không giải thích:\n\n"${clean.slice(0, 800)}"`;
            const summary = await fetchAiSummary(prompt);
            if (summary) setAiSummaries(prev => ({ ...prev, [key]: summary.trim() }));
        } catch(e) { console.error(e); }
    };

    // Lấy tất cả các mốc từ storyHistory (những mục có SCENE_HEADER)
    const timelinePoints = [];

    for (let i = 0; i < storyHistory.length; i++) {
        const item = storyHistory[i];
        if (item.type === 'story') {
            const headerMatch = item.content.match(/\[SCENE_HEADER:\s*([^\]]+)\]/i);
            if (headerMatch) {
                const headerData = parseKeyValueString(headerMatch[1]);

                // Làm sạch nội dung: bỏ toàn bộ tag hệ thống
                let cleanContent = item.content
                    .replace(/\[SCENE_HEADER:[^\]]*\]/gi, '')
                    .replace(/\[[A-Z_]+:[^\]]*\]/g, '')
                    .replace(/\*\*[^*]*\*\*/g, '')
                    .trim();

                // Bỏ qua các đoạn mô tả thời tiết/bối cảnh thuần túy ở đầu
                // (thường là đoạn ngắn không có động từ hành động)
                const paragraphs = cleanContent
                    .split(/\n{2,}/)
                    .map(p => p.trim())
                    .filter(p => p.length > 20);

                // Ưu tiên đoạn có nhân vật hành động (có chứa tên nhân vật hoặc động từ mạnh)
                const actionKeywords = /nói|hỏi|nhìn|bước|chạy|ngồi|đứng|cảm thấy|nghĩ|nhớ|quyết|lao|đánh|kéo|đẩy|mở|đóng|cầm|ném|gọi|trả lời|im lặng|thở|rút|rời|đến|vào|ra|lên|xuống/i;
                let bestPara = paragraphs.find(p => actionKeywords.test(p)) || paragraphs[0] || '';

                // Tóm tắt thực sự: ưu tiên câu có hành động quan trọng, không chỉ lấy câu đầu
                const allSentences = cleanContent.match(/[^.!?…]+[.!?…]+/g) || [];
                const impactKw = /quyết định|phát hiện|nhận ra|tiết lộ|tuyên bố|tấn công|trốn thoát|bị bắt|bị thương|chạy trốn|đối mặt|bị đe dọa|cảnh báo|âm mưu|thách thức|thất bại|chiến thắng|gặp gỡ|từ chối|chấp nhận|hi sinh|phản bội|đặt cược|liều lĩnh|đột phá/i;
                // Lấy câu quan trọng nhất (có từ khóa hành động mạnh) từ toàn bộ đoạn truyện
                const impactSentence = allSentences.find(s => impactKw.test(s));
                // Câu nhân vật nói trực tiếp (trong dấu ngoặc kép)
                const dialogSentence = allSentences.find(s => /[""]/.test(s) && s.length > 15);
                // Câu có tên nhân vật chính kèm hành động
                const charSentence = allSentences.find(s => /[A-ZĐÀÁẢÃẠĂẶẲẴẮẤẦẨẪẬÊỆỂỄẾỐỒỔỖỘÙÚỦŨỤƯỰỬỮ][a-zđàáảãạăặẳẵắấầẩẫậêệểễếốồổỗộùúủũụưựửữ]+\s+[a-zđàáảãạăặẳẵắấầẩẫậêệểễếốồổỗộùúủũụưựửữ]+/.test(s) && s.length > 20);
                // Ưu tiên: câu hành động mạnh > câu có dialog > câu có nhân vật > câu cuối có nghĩa > câu đầu
                const meaningfulLast = allSentences.slice(-3).find(s => s.length > 15 && !/^\s*$/.test(s));
                const chosen = impactSentence || dialogSentence || charSentence || meaningfulLast || allSentences[0] || bestPara;
                let preview = (chosen || '').trim();
                if (preview.length > 180) preview = preview.slice(0, 177) + '...';

                const newTime = headerData.Time || '';
                const newDate = headerData.Date || '';
                const newLoc  = headerData.Location || '';

                // Bỏ qua nếu trùng time+date+location với point ngay trước
                const prev = timelinePoints[timelinePoints.length - 1];
                const isDuplicate = prev && prev.time === newTime && prev.date === newDate && prev.location === newLoc;

                if (!isDuplicate) {
                    timelinePoints.push({
                        type: 'story',
                        index: i,
                        time: newTime,
                        date: newDate,
                        location: newLoc,
                        weather: headerData.Weather || '',
                        contentPreview: preview || 'Không có tóm tắt.',
                        fullContent: cleanContent
                    });
                } else {
                    // Trùng header → gộp nội dung vào point trước (cập nhật preview nếu tốt hơn)
                    if (preview && preview.length > (prev.contentPreview || '').length) {
                        prev.contentPreview = preview;
                    }
                    prev.fullContent = (prev.fullContent || '') + '\n\n' + cleanContent;
                }
            }
        }
    }

    // Sự kiện thế giới đã được tách ra khỏi timeline - xem riêng qua panel Sự Kiện Thế Giới

    // Sắp xếp theo thời gian (dựa vào date và time)
    timelinePoints.sort((a, b) => {
        const dateA = a.date ? new Date(a.date.split('/').reverse().join('-')) : new Date(0);
        const dateB = b.date ? new Date(b.date.split('/').reverse().join('-')) : new Date(0);
        if (dateA.getTime() !== dateB.getTime()) return dateA.getTime() - dateB.getTime();
        const timeA = a.time || '00:00';
        const timeB = b.time || '00:00';
        return timeA.localeCompare(timeB);
    });

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[130]" onClick={onClose}>
            <div className="bg-[#0B0F19] rounded-2xl shadow-2xl w-full max-w-4xl max-h-[80vh] flex flex-col border border-indigo-500/30" onClick={(e) => e.stopPropagation()}>
                <div className="p-4 border-b border-white/10 flex justify-between items-center bg-[#121826] rounded-t-2xl">
                    <h3 className="text-xl font-bold text-indigo-400 flex items-center gap-2">
                        <span className="text-2xl">⏳</span> Dòng Thời Gian
                        {isAutoSummarizing && (
                            <span className="text-[11px] font-normal text-indigo-300/60 animate-pulse ml-1">
                                ✨ AI đang tóm tắt...
                            </span>
                        )}
                    </h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-white p-2 rounded-full hover:bg-gray-800 transition-colors">
                        ✕
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6">
                    {timelinePoints.length === 0 ? (
                        <p className="text-gray-500 text-center py-10">Chưa có mốc thời gian nào được ghi nhận.</p>
                    ) : (
                        <div className="relative pl-8 border-l-2 border-indigo-500/30 ml-4 space-y-6">
                            {timelinePoints.map((point, idx) => (
                                <div key={idx} className="relative group">
                                    {/* Dot trên trục */}
                                    <div className={`absolute -left-[41px] top-3 w-5 h-5 rounded-full border-2 flex items-center justify-center shadow-lg transition-transform group-hover:scale-125 ${point.type === 'story' ? 'bg-indigo-900 border-indigo-400' : 'bg-amber-900 border-amber-400'}`}>
                                        <div className={`w-2 h-2 rounded-full ${point.type === 'story' ? 'bg-indigo-300' : 'bg-amber-300'}`}></div>
                                    </div>

                                    <div
                                        className={`p-4 rounded-xl border transition-all duration-200 ${point.type === 'story'
                                            ? 'bg-indigo-900/10 border-indigo-500/20 hover:bg-indigo-900/25 hover:border-indigo-400/40 cursor-pointer'
                                            : 'bg-amber-900/10 border-amber-500/20'}`}
                                        onClick={() => point.type === 'story' && onJumpToStoryIndex(point.index)}
                                    >
                                        {/* Hàng 1: thời gian + địa điểm */}
                                        <div className="flex flex-wrap items-center gap-1.5 mb-2">
                                            {(point.time || point.date) && (
                                                <span className="text-[11px] font-mono font-bold bg-black/50 px-2 py-0.5 rounded-md text-indigo-300 border border-indigo-500/20">
                                                    🕐 {point.time && point.date ? `${point.time} · ` : ''}{point.date || point.time}
                                                </span>
                                            )}
                                            {!point.time && !point.date && (
                                                <span className="text-[11px] font-mono bg-black/30 px-2 py-0.5 rounded-md text-gray-500 border border-gray-600/20">
                                                    🕐 Chưa rõ thời điểm
                                                </span>
                                            )}
                                            {point.location && (
                                                <span className="text-[11px] bg-rose-900/30 px-2 py-0.5 rounded-md text-rose-300 border border-rose-500/20">
                                                    📍 {point.location}
                                                </span>
                                            )}
                                            {point.type === 'event' && (
                                                <span className="text-[11px] bg-amber-900/30 px-2 py-0.5 rounded-md text-amber-300 border border-amber-500/20 font-bold">
                                                    ⚡ {point.eventName}
                                                </span>
                                            )}
                                        </div>

                                        {/* Hàng 2: tóm tắt nội dung */}
                                        {point.type === 'story' && (() => {
                                            const key = `${point.date}_${point.time}_${point.index}`;
                                            const aiText = aiSummaries[key];
                                            return (
                                                <div className="mt-1">
                                                    {aiText ? (
                                                        <p className="text-[13px] text-gray-200 leading-relaxed line-clamp-4">
                                                            {aiText}
                                                        </p>
                                                    ) : isAutoSummarizing ? (
                                                        <p className="text-[12px] text-indigo-400/50 italic animate-pulse">
                                                            ✨ Đang tóm tắt...
                                                        </p>
                                                    ) : (
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); generateAiSummary(point); }}
                                                            className="text-[11px] text-indigo-400/60 hover:text-indigo-300 transition-colors"
                                                        >
                                                            ✨ Tóm tắt đoạn này
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                        {point.type === 'event' && (
                                            <div className="space-y-1 mt-1">
                                                {(point.outcome || point.status) && (
                                                    <p className="text-[13px] text-amber-200/70 italic leading-relaxed">
                                                        {point.outcome || point.status}
                                                    </p>
                                                )}
                                                {point.deadlineText && (
                                                    <p className="text-[11px] font-bold text-red-400">
                                                        ⏳ {point.deadlineText}
                                                    </p>
                                                )}
                                            </div>
                                        )}

                                        {/* Hàng 3: thời tiết nếu có */}
                                        {point.weather && (
                                            <p className="text-[11px] text-gray-500 mt-1.5">🌤️ {point.weather}</p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="p-4 border-t border-white/10 bg-[#121826] rounded-b-2xl">
                    <button onClick={onClose} className="w-full bg-[#1A233A] hover:bg-[#232F4C] text-white font-bold py-2 rounded-xl transition-colors">
                        Đóng
                    </button>
                </div>
            </div>
        </div>
    );
};

const GameplayScreen = ({ 
    goHome, gameSettings, restartGame, storyHistory, isLoading, 
    currentStory, streamingText, choices, handleChoice, formatStoryText, customActionInput, 
    setCustomActionInput, handleCustomAction, knowledgeBase, setShowCharacterInfoModal, 
    handleGenerateSuggestedActions, isGeneratingSuggestedActions,
    isSaving, setShowMemoryModal, setShowWorldKnowledgeModal, handleSaveGameToFile,
    finalPersonality, handleRemoveStatus, setShowSkillFusionModal,
    appearance, setShowAppearanceModal,
    setShowAuditModal, openQuickLoreModal,
    handleRewriteLastTurn, handleEditStoryLine,
    handleExportStoryToTxt,
    apiPhase, // <--- THÊM PROP NÀY ĐỂ KẾT NỐI API KÉP
    fetchGenericGeminiText,
    aiSummaries, setAiSummaries // <--- TIMELINE AI SUMMARIES (Lifted state)
}) => {
        // --- THÊM STATE QUẢN LÝ THU GỌN/MỞ RA ---
    const [isStatusExpanded, setIsStatusExpanded] = useState(true);
    const [isTitlesExpanded, setIsTitlesExpanded] = useState(true);
const [isTimeExpanded, setIsTimeExpanded] = useState(true);       // thêm mới
const [isEventsExpanded, setIsEventsExpanded] = useState(true);   // thêm mới
    const lightMode = appearance.theme === 'light' || appearance.theme === 'sepia';
    const [showTimelineModal, setShowTimelineModal] = useState(false);
const storyContainerRef = useRef(null);
const jumpToStoryIndex = (index) => {
    const element = document.getElementById(`story-item-${index}`);
    if (element) element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setShowTimelineModal(false);
};
    
    // Nắn Theme riêng cho Box Truyện để hiển thị chính xác Sepia/OLED
    let storyBoxTheme = 'bg-[#121826]/60 border-white/5 text-gray-100'; // Dark
    if (appearance.theme === 'light') storyBoxTheme = 'bg-white/80 border-gray-300 text-gray-900';
    else if (appearance.theme === 'sepia') storyBoxTheme = 'bg-[#FDF6E3]/90 border-[#D4C4A8] text-[#433422] shadow-[inset_0_0_20px_rgba(139,69,19,0.05)]';
    else if (appearance.theme === 'oled') storyBoxTheme = 'bg-black border-gray-800 text-gray-300';

    return (
    <div className={`min-h-screen flex flex-col p-2 md:p-4 transition-colors duration-500 ${lightMode ? 'bg-[#E5E7EB] text-gray-900' : (appearance.theme === 'oled' ? 'bg-black text-gray-400' : 'bg-[#0B0F19] text-gray-100')}`} style={{ fontFamily: appearance.font }}>
        <header className={`flex flex-col sm:flex-row justify-between items-center mb-4 gap-3 p-3 backdrop-blur-md rounded-2xl border shadow-[0_4px_24px_rgba(0,0,0,0.5)] transition-colors duration-500 ${lightMode ? 'bg-white/90 border-gray-200' : 'bg-[#0e1420]/90 border-white/8'}`}>
            <button onClick={goHome} className={`font-semibold py-2 px-3.5 rounded-xl border transition-all flex items-center self-start sm:self-center text-sm shadow-sm ${lightMode ? 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200' : 'bg-white/5 hover:bg-white/10 text-gray-300 border-white/8 hover:border-indigo-400/40'}`}>
                <span className="mr-1.5 opacity-70">↩️</span> Trang Chủ
            </button>
            <div className="text-center flex-1 mx-2 order-first sm:order-none w-full sm:max-w-full relative"> 
                <h1 className="text-xl md:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-pink-400 to-rose-400 drop-shadow-md tracking-tight" title={gameSettings.theme}>{gameSettings.theme || "Cuộc Phiêu Lưu"}</h1>
                 
                {gameSettings.isFanfiction && gameSettings.fanfictionIP && (
                     <div className="text-[11px] text-indigo-300/80 flex items-start justify-center text-center mt-1 uppercase tracking-wider font-bold" title={`Đồng nhân: ${gameSettings.fanfictionIP}`}>
                        <span className="mr-1.5 opacity-70">📚</span> Nguyên tác: <span className="ml-1 text-indigo-200">{gameSettings.fanfictionIP}</span>
                    </div>
                )}

                 {gameSettings.characterPersonality && (
                    <p className="text-[11px] text-cyan-300/70 flex items-center justify-center mt-1 uppercase tracking-wider font-semibold" title={`Tính cách: ${gameSettings.characterPersonality}`}>
                        <span className="mr-1.5 opacity-60">🎭</span> <span className="text-cyan-200/80">{finalPersonality}</span>
                    </p>
                )}
                {gameSettings.useCharacterGoal && gameSettings.characterGoal && (
                     <div className="text-[11px] text-rose-300/70 flex items-start justify-center text-center mt-0.5 uppercase tracking-wider font-semibold" title={`Mục tiêu: ${gameSettings.characterGoal}`}>
                        <span className="mr-1.5 opacity-60">🎯</span> <span className="text-rose-200/80">{gameSettings.characterGoal}</span>
                    </div>
                )}
            </div>
            <div className="flex gap-1.5 self-end sm:self-center flex-wrap justify-end items-center">

                <div className={`font-bold py-2 px-2.5 sm:px-3 rounded-xl border flex items-center text-[11px] sm:text-xs shadow-sm transition-all ${lightMode ? 'bg-indigo-50 text-indigo-600 border-indigo-200' : 'bg-indigo-950/50 text-indigo-300/80 border-indigo-500/20'}`} title="Số lượt đã qua">
                    <span className="opacity-70 mr-1 sm:mr-1.5 text-xs">⏳</span> <span>Lượt {storyHistory.filter(item => item.type === 'story').length}</span>
                </div>

                {isSaving && <div className="text-xs text-pink-400/70 font-medium italic animate-pulse tracking-wide flex items-center gap-1.5"><span className="w-1.5 h-1.5 bg-pink-500 rounded-full animate-pulse"></span>Đang lưu...</div>}
                 
                <button onClick={handleExportStoryToTxt} disabled={isLoading || storyHistory.filter(i => i.type === 'story').length === 0} className={`font-semibold py-2 px-3 rounded-xl border transition-all flex items-center text-xs shadow-sm disabled:opacity-40 ${lightMode ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' : 'bg-emerald-950/40 hover:bg-emerald-900/50 text-emerald-300/80 border-emerald-500/20 hover:border-emerald-400/40'}`} title="Xuất văn bản thuần để đọc như tiểu thuyết">
                    <span className="opacity-70 sm:mr-1.5">📄</span> <span className="hidden sm:inline">Xuất Truyện</span>
                </button>

                <button onClick={handleSaveGameToFile} disabled={isLoading} className={`font-semibold py-2 px-3 rounded-xl border transition-all flex items-center text-xs shadow-sm disabled:opacity-40 ${lightMode ? 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100' : 'bg-white/4 hover:bg-white/8 text-gray-300/80 border-white/8 hover:border-cyan-400/30'}`}>
                    <span className="opacity-70 sm:mr-1.5">📥</span> <span className="hidden sm:inline">Lưu Tệp</span>
                </button>
                <button onClick={() => setShowWorldKnowledgeModal(true)} disabled={isLoading} className={`font-semibold py-2 px-3 rounded-xl border transition-all flex items-center text-xs shadow-sm disabled:opacity-40 ${lightMode ? 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100' : 'bg-white/4 hover:bg-white/8 text-gray-300/80 border-white/8 hover:border-green-400/30'}`}>
                    <span className="opacity-70 sm:mr-1.5">📜</span> <span className="hidden sm:inline">Tri Thức</span>
                </button>
                <button onClick={() => setShowMemoryModal(true)} disabled={isLoading} className={`font-semibold py-2 px-3 rounded-xl border transition-all flex items-center text-xs shadow-sm disabled:opacity-40 ${lightMode ? 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100' : 'bg-white/4 hover:bg-white/8 text-gray-300/80 border-white/8 hover:border-pink-400/30'}`}>
                    <span className="opacity-70 sm:mr-1.5">🧠</span> <span className="hidden sm:inline">Ký Ức</span>
                </button>
                <button onClick={() => setShowCharacterInfoModal(true)} disabled={isLoading} className={`font-semibold py-2 px-3 rounded-xl border transition-all flex items-center text-xs shadow-sm disabled:opacity-40 ${lightMode ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100' : 'bg-amber-950/30 hover:bg-amber-900/40 text-amber-300/80 border-amber-500/20 hover:border-amber-400/40'}`}>
                    <span className="opacity-70 sm:mr-1.5">📝</span> <span className="hidden sm:inline">Thông Tin</span>
                </button>
            <button onClick={() => setShowAppearanceModal(true)} className={`px-3 h-[34px] rounded-xl font-bold transition-all shadow-sm border flex items-center justify-center ${lightMode ? 'bg-pink-50 text-pink-600 border-pink-200 hover:bg-pink-100' : 'bg-pink-950/30 text-pink-400/80 border-pink-500/20 hover:bg-pink-900/40'}`} title="Cài đặt giao diện">
                <span className="text-sm">🎨</span> <span className="hidden sm:inline ml-1.5 text-[11px] uppercase tracking-wider font-black">Giao Diện</span>
            </button>
            </div>
        </header>
        
            {/* Đổi từ grid-cols-3 thành grid-cols-2 vì đã xóa tab Nhiệm Vụ */}        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
            {/* ── KHỐI THỜI GIAN & ĐỊA ĐIỂM ── */}
            <div className={`p-4 rounded-2xl border relative overflow-hidden transition-colors duration-500 ${lightMode ? 'bg-white/90 border-gray-200 shadow-sm' : 'bg-[#0d1220]/80 border-cyan-500/10 shadow-[0_4px_20px_rgba(6,182,212,0.05)]'}`}>
    <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-cyan-400 to-teal-500 opacity-70"></div>
    <div className="flex justify-between items-center mb-3">
        <h4 
            className="text-xs uppercase tracking-[0.2em] font-bold text-cyan-400/80 flex items-center gap-2 cursor-pointer hover:text-cyan-300 transition-colors"
            onClick={() => setShowTimelineModal(true)}
            title="Xem dòng thời gian"
        >
            <span className="text-sm">📅</span> Dòng Thời Gian
        </h4>
        <span 
            className="text-cyan-500 font-bold transform transition-transform duration-300 cursor-pointer"
            onClick={() => setIsTimeExpanded(!isTimeExpanded)}
            style={{ transform: isTimeExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
        >
            ▼
        </span>
    </div>

    {isTimeExpanded && (() => {
        const wt = knowledgeBase.worldTime;
        const pad = (n) => String(n).padStart(2, '0');
        const clock = wt ? `${pad(wt.hour)}:${pad(wt.minute)}` : '--:--';
        const days = ['Chủ Nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'];
        // Dùng setUTCFullYear để tránh JS hiểu year 1-99 thành 1901-1999
        const dateObj = wt ? (() => { const d = new Date(0); d.setUTCFullYear(wt.year, wt.month - 1, wt.day); return d; })() : null;
        const dayName = dateObj ? days[dateObj.getUTCDay()] : '';
        const dateStr = (wt && wt.year > 1) ? `${dayName}, Ngày ${wt.day} Tháng ${wt.month} Năm ${wt.year}` : (wt ? 'Đang khởi tạo...' : 'Chưa có dữ liệu');
        const lastLocation = knowledgeBase.locations?.length > 0 ? knowledgeBase.locations[knowledgeBase.locations.length - 1] : null;
        return (
            <div className="space-y-2 animate-[fadeIn_0.2s_ease-out]">
                <div className={`flex items-center gap-3 px-3 py-2 rounded-xl border ${lightMode ? 'bg-cyan-50 border-cyan-200' : 'bg-[#0d1a24] border-cyan-500/20'}`}>
                    <span className="text-2xl font-mono font-bold text-cyan-300 tracking-widest leading-none">{clock}</span>
                    <span className={`text-xs font-semibold leading-tight ${lightMode ? 'text-cyan-800' : 'text-cyan-100/80'}`}>{dateStr}</span>
                </div>
                <div onClick={() => lastLocation && openQuickLoreModal(lastLocation, 'locations')} className={`flex items-center gap-2 px-3 py-2 rounded-xl border transition-all duration-200 ${lastLocation ? 'cursor-pointer hover:brightness-125 hover:translate-x-1' : ''} ${lightMode ? 'bg-teal-50 border-teal-200' : 'bg-[#0d1f1a] border-teal-500/20'}`}>
                    <span className="text-base shrink-0">📍</span>
                    <div className="flex flex-col min-w-0">
                        <span className={`text-xs font-bold leading-tight ${lightMode ? 'text-teal-900' : 'text-teal-100'}`}>{lastLocation?.Name ?? 'Không rõ địa điểm'}</span>
                        {lastLocation?.Description && <span className="text-[10px] text-teal-500/70 mt-0.5 line-clamp-1">{lastLocation.Description}</span>}
                    </div>
                    {lastLocation && <span className="ml-auto text-teal-500/40 text-xs shrink-0">›</span>}
                </div>
            </div>
        );
    })()}
</div>

            {/* ── KHỐI SỰ KIỆN THẾ GIỚI ── */}
            <div className={`p-4 rounded-2xl border relative overflow-hidden transition-colors duration-500 ${lightMode ? 'bg-white/90 border-gray-200 shadow-sm' : 'bg-[#0d1220]/80 border-amber-500/10 shadow-[0_4px_20px_rgba(245,158,11,0.05)]'}`}>
                <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-amber-400 to-orange-500 opacity-70"></div>
                <div
                    className="flex justify-between items-center cursor-pointer mb-3"
                    onClick={() => setIsEventsExpanded(!isEventsExpanded)}
                >
                    <h4 className="text-xs uppercase tracking-[0.2em] font-bold text-amber-400/80 flex items-center gap-2">
                        <span className="text-sm">⚡</span> Sự Kiện Thế Giới
                    </h4>
                    <span className="text-amber-500 font-bold transform transition-transform duration-300"
                          style={{ transform: isEventsExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>▼</span>
                </div>

                {isEventsExpanded && (
                    (!knowledgeBase.worldEvents || knowledgeBase.worldEvents.length === 0) ? (
                        <p className="text-xs text-gray-500/70 italic mt-1 font-medium animate-[fadeIn_0.2s_ease-out]">
                            Chưa có sự kiện nào được ghi nhận.
                        </p>
                    ) : (
                        <ul className="space-y-2 animate-[fadeIn_0.2s_ease-out]">
                            {knowledgeBase.worldEvents.map((event) => (
                                <li
                                    key={event.id ?? crypto.randomUUID()}
                                    onClick={() => openQuickLoreModal({
    ...event,
    Name:         event.event_name,
    Description:  event.status === 'Interlude' ? (event.fullContent || event.outcome) : (event.description || event.details || null),
    description:  event.description || event.details || null,
    status:       event.status,
    outcome:      event.outcome,
    faction:      event.faction,
    location:     event.location,
    scale:        event.scale,
    deadline_days: event.deadline_days,
}, 'worldEvents')}
                                    className={`relative px-3 py-2 rounded-xl border cursor-pointer hover:brightness-125 hover:translate-x-1 transition-all duration-200 overflow-hidden ${lightMode ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-amber-500/10 border-amber-400/30 text-amber-100'}`}
                                >
                                    <div className="absolute left-0 top-0 h-full w-[3px] rounded-l-xl bg-amber-400"></div>
                                    <div className="pl-1">
                                        <p className="text-xs font-bold leading-snug">
                                            {event.event_name ?? 'Sự kiện không tên'}
                                        </p>
                                        {(() => {
                                            // Normalize status — xóa text đếm ngược nếu AI lỡ viết vào status
                                            let statusRaw = (event.status || '').trim();
                                            // Parse & xóa pattern "Còn X ngày/giờ" ra khỏi status
                                            statusRaw = statusRaw.replace(/(Còn|Đếm ngược)\s+\d+(?:\.\d+)?\s*(ngày|giờ|phút|days|hours)/gi, '').trim();
                                            // Normalize tiếng Anh → tiếng Việt
                                            const sMap = {'ongoing':'Đang diễn ra','resolved':'Đã kết thúc','escalating':'Đang leo thang','escalated':'Leo thang','suppressed':'Bị dập tắt','active':'Đang diễn ra','completed':'Đã kết thúc','pending':'Sắp diễn ra','critical':'Nguy cấp','dormant':'Tạm lắng'};
                                            const normalized = sMap[statusRaw.toLowerCase()] || statusRaw || 'Đang diễn ra';
                                            const statusLower = normalized.toLowerCase();

                                            const isFinished = ['đã kết thúc','kết thúc','lịch sử','resolved','ended','completed'].some(s => statusLower.includes(s));

                                            // Tính countdown từ deadline_days
                                            let countdownText = '';
                                            let hasDeadline = false;
                                            if (event.deadline_days != null) {
                                                const d = parseFloat(event.deadline_days);
                                                if (!isNaN(d)) {
                                                    hasDeadline = true;
                                                    if (d <= 0) countdownText = 'Đã đến lúc!';
                                                    else if (d < 1/24) countdownText = `Còn ${Math.round(d*24*60)} phút`;
                                                    else if (d < 1) {
                                                        const h = Math.floor(d*24);
                                                        const mn = Math.round((d*24-h)*60);
                                                        countdownText = mn > 0 ? `Còn ${h} giờ ${mn} phút` : `Còn ${h} giờ`;
                                                    } else {
                                                        const days = Math.floor(d);
                                                        const h = Math.round((d-days)*24);
                                                        countdownText = h > 0 ? `Còn ${days} ngày ${h} giờ` : `Còn ${days} ngày`;
                                                    }
                                                }
                                            }

                                            const isUpcoming = !isFinished && (
                                                ['sắp','pending','chưa bắt đầu','chưa diễn ra','chuẩn bị'].some(s => statusLower.includes(s))
                                            );

                                            if (isFinished) return (
                                                <p className="text-[10px] text-gray-500/70 mt-0.5 line-clamp-1 flex items-center gap-1">
                                                    <span>✅</span><span>Đã kết thúc</span>
                                                </p>
                                            );

                                            // Kiểm tra xem đang diễn ra không (để hiện chấm đỏ)
                                            const isActiveNow = ['đang diễn ra','đang leo thang','leo thang','nguy cấp','đang hoạt động','đang trỗi dậy'].some(s => statusLower.includes(s));

                                            return (
                                                <div className="mt-0.5">
                                                    {/* Status text với chấm đỏ nhấp nháy nếu đang diễn ra */}
                                                    <p className={`text-[10px] line-clamp-1 flex items-center gap-1 ${isActiveNow ? 'text-red-400/90' : 'text-amber-400/80'}`}>
                                                        {isActiveNow && (
                                                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shrink-0"></span>
                                                        )}
                                                        <span>{normalized}</span>
                                                    </p>
                                                    {hasDeadline && (
                                                        <p className="text-[10px] mt-0.5 line-clamp-1 flex items-center gap-1" style={{color: isUpcoming ? '#facc15cc' : '#f87171e6'}}>
                                                            <span className="animate-pulse">{isUpcoming ? '⏳' : '🔴'}</span>
                                                            <span>{countdownText}</span>
                                                        </p>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )
                )}
            </div>


            {/* --- KHỐI 1: CƠ THỂ / TINH THẦN --- */}
            <div className={`p-4 rounded-2xl border relative overflow-hidden transition-colors duration-500 ${lightMode ? 'bg-white/90 border-gray-200 shadow-sm' : 'bg-[#0d1220]/80 border-blue-500/10 shadow-[0_4px_20px_rgba(59,130,246,0.05)]'}`}>
                <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-blue-500 to-cyan-400 opacity-50"></div>
                {/* Header Có thể Click để Thu gọn/Mở ra */}
                <div 
                    className="flex justify-between items-center cursor-pointer mb-3"
                    onClick={() => setIsStatusExpanded(!isStatusExpanded)}
                >
                    <h4 className="text-xs uppercase tracking-[0.2em] font-bold text-cyan-400/80 flex items-center gap-2">
                        <span className="text-sm">💠</span> Cơ Thể / Tinh Thần
                    </h4>
                    <span className="text-cyan-500 font-bold transform transition-transform duration-300" style={{ transform: isStatusExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>▼</span>
                </div>
                
                {/* Nội dung được ẩn/hiện dựa trên State */}
                {isStatusExpanded && (
                    (knowledgeBase.playerStatus && knowledgeBase.playerStatus.length > 0) ? (
                    <div className="flex flex-wrap gap-2 text-xs animate-[fadeIn_0.2s_ease-out]">
                        {knowledgeBase.playerStatus.map((status) => {
                             let icon, glowColor, borderColor, textColor;
                             switch (status.type?.toLowerCase()) {
                                 case 'buff': icon = '✅'; glowColor = 'shadow-[0_0_10px_rgba(34,197,94,0.15)]'; borderColor = 'border-green-500/30'; textColor = 'text-green-300'; break;
                                 case 'debuff': icon = '💔'; glowColor = 'shadow-[0_0_10px_rgba(239,68,68,0.15)]'; borderColor = 'border-red-500/30'; textColor = 'text-red-300'; break;
                                 case 'injury': icon = '⚠️'; glowColor = 'shadow-[0_0_10px_rgba(234,179,8,0.15)]'; borderColor = 'border-amber-500/30'; textColor = 'text-amber-300'; break;
                                 default: icon = 'ℹ️'; glowColor = 'shadow-[0_0_10px_rgba(56,189,248,0.15)]'; borderColor = 'border-cyan-500/30'; textColor = 'text-cyan-300'; break;
                             }
                             return (
                                <div key={status.id} 
                                     onClick={() => openQuickLoreModal(status, 'playerStatus')}
                                     className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border cursor-pointer hover:brightness-125 hover:scale-105 ${glowColor} ${lightMode ? 'bg-gray-50' : 'bg-[#1A233A]'} ${borderColor} transition-all duration-200`} 
                                >
                                    <div className="flex items-center flex-grow min-w-0 gap-1.5 overflow-hidden">
                                        <span className="opacity-80 text-[10px] flex-shrink-0">{icon}</span>
                                        <span className={`truncate font-semibold text-[11px] ${textColor}`}>{String(status.name || 'Không tên')}</span>
                                        {status.remainingMs != null && status.remainingMs > 0 && (() => {
                                            const ms = status.remainingMs;
                                            let label, urgent;
                                            if (ms >= 86400000) { label = `${Math.ceil(ms/86400000)}n`; urgent = false; }
                                            else if (ms >= 3600000) { label = `${Math.ceil(ms/3600000)}h`; urgent = ms < 7200000; }
                                            else { label = `${Math.ceil(ms/60000)}p`; urgent = true; }
                                            return (
                                                <span className={`flex-shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-md border leading-none
                                                    ${urgent
                                                        ? 'bg-rose-900/40 border-rose-500/40 text-rose-300'
                                                        : 'bg-cyan-900/30 border-cyan-500/30 text-cyan-400'}`}>
                                                    ⏱{label}
                                                </span>
                                            );
                                        })()}
                                    </div>
                                    {/* Thêm e.stopPropagation() để khi bấm nút X xóa trạng thái thì nó không bị mở thẻ bài lên */}
                                    <button onClick={(e) => { e.stopPropagation(); handleRemoveStatus(status); }} className="ml-3 text-gray-500 hover:text-red-400 transition-colors flex-shrink-0 font-bold">&times;</button>
                                </div>
                             );
                        })}
                    </div>
                    ) : (
                        <p className="text-xs text-gray-500/70 italic mt-1 font-medium animate-[fadeIn_0.2s_ease-out]">Bình thường, không có gì đáng ngại.</p>
                    )
                )}
            </div>

            {/* --- KHỐI 2: DANH HIỆU --- */}
            <div className={`p-4 rounded-2xl border relative overflow-hidden transition-colors duration-500 ${lightMode ? 'bg-white/90 border-gray-200 shadow-sm' : 'bg-[#0d1220]/80 border-indigo-500/10 shadow-[0_4px_20px_rgba(99,102,241,0.05)]'}`}>
                <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-indigo-500 to-purple-500 opacity-50"></div>
                {/* Header Có thể Click để Thu gọn/Mở ra */}
                <div 
                    className="flex justify-between items-center cursor-pointer mb-3"
                    onClick={() => setIsTitlesExpanded(!isTitlesExpanded)}
                >
                    <h4 className="text-xs uppercase tracking-[0.2em] font-bold text-indigo-400/80 flex items-center gap-2">
                        <span className="text-sm">🏆</span> Danh Hiệu
                    </h4>
                    <span className="text-indigo-500 font-bold transform transition-transform duration-300" style={{ transform: isTitlesExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>▼</span>
                </div>

                {/* Nội dung được ẩn/hiện dựa trên State */}
                {isTitlesExpanded && (
                    (knowledgeBase.titles && knowledgeBase.titles.length > 0) ? (
                    <ul className="space-y-2 text-sm animate-[fadeIn_0.2s_ease-out]">
                        {knowledgeBase.titles.map((title) => (
                            <li key={title.id || crypto.randomUUID()} 
                                onClick={() => openQuickLoreModal(title, 'titles')}
                                className={`px-3 py-1.5 rounded-lg border shadow-[0_0_10px_rgba(99,102,241,0.05)] cursor-pointer hover:brightness-125 hover:translate-x-1 transition-all duration-200 ${lightMode ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-[#1A233A] border-indigo-500/30 text-indigo-200'}`} 
                            >
                                <span className="font-bold text-indigo-300 mr-1.5">[{title.Scope || title.Region || 'Chung'}]</span>
                                <span className={`font-semibold ${lightMode ? 'text-indigo-900' : 'text-gray-100'}`}>{title.Name}</span>
                            </li>
                        ))}
                    </ul>
                    ) : (
                        <p className="text-xs text-gray-500/70 italic mt-1 font-medium animate-[fadeIn_0.2s_ease-out]">Kẻ vô danh tiểu tốt.</p>
                    )
                )}
            </div>

        </div>

        <div className={`flex-grow backdrop-blur-sm p-4 md:p-8 rounded-3xl overflow-y-auto mb-5 scrollbar-thin scrollbar-track-transparent border relative transition-colors duration-500 ${storyBoxTheme} ${lightMode ? 'scrollbar-thumb-gray-300 shadow-sm' : 'scrollbar-thumb-[#2E3C56] shadow-[inset_0_0_60px_rgba(0,0,0,0.4)]'}`} style={{ maxHeight: '55vh', minHeight: '300px' }} id="story-content-area">
            <div className="flex items-center justify-center mb-8 opacity-30">
                <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-gray-400"></div>
                <span className={`mx-4 text-[10px] tracking-[0.35em] uppercase font-semibold ${lightMode ? 'text-gray-500' : 'text-gray-500'}`}>Diễn biến</span>
                <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-gray-400"></div>
            </div>

            {storyHistory.map((item, storyIndex) => (
    <StoryItem 
        key={item.id} 
        item={item} 
        formatStoryText={formatStoryText} 
        fontSize={appearance.fontSize} 
        lightMode={lightMode} 
        onEdit={handleEditStoryLine} 
        storyIndex={storyIndex} 
    />
))}

            {/* (v35) STREAMING TEXT: Hiển thị text đang stream từ AI 2 theo thời gian thực */}
            {streamingText !== '' && (
                <div className={`relative p-5 md:p-7 rounded-2xl border shadow-lg mt-2 transition-all duration-300 ${lightMode ? 'bg-indigo-50/70 border-indigo-200/80' : 'bg-[#0e1520]/90 border-indigo-500/25'}`}>
                    {/* Thanh gradient chạy trên đỉnh khi đang stream */}
                    <div className="absolute top-0 left-0 right-0 h-[2px] rounded-t-2xl overflow-hidden">
                        <div className={`h-full w-full animate-pulse ${lightMode ? 'bg-gradient-to-r from-indigo-300 via-purple-400 to-indigo-300' : 'bg-gradient-to-r from-indigo-600/60 via-purple-500/80 to-indigo-600/60'}`} />
                    </div>
                    <div className="leading-relaxed whitespace-pre-wrap" style={{ fontSize: `${appearance.fontSize}px`, fontFamily: appearance.font }}>
                        {formatStoryText(streamingText)}
                        {/* Cursor nhấp nháy */}
                        <span className={`inline-block w-[2px] h-[1.1em] ml-0.5 align-middle animate-[blink_0.9s_step-end_infinite] ${lightMode ? 'bg-indigo-500' : 'bg-indigo-400'}`}
                            style={{ animationName: 'blink', animationDuration: '0.9s', animationTimingFunction: 'step-end', animationIterationCount: 'infinite' }} />
                    </div>
                    {/* Badge "đang viết" góc dưới phải */}
                    <div className={`absolute bottom-2 right-3 flex items-center gap-1.5 ${lightMode ? 'text-indigo-400' : 'text-indigo-500/70'}`}>
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                        <span className="text-[10px] tracking-widest uppercase font-medium opacity-70">Đang viết...</span>
                    </div>
                </div>
            )}
            
            {/* PHASE 5: BUILD THẾ GIỚI */}
            {apiPhase === 5 && (
                <div className="flex flex-col items-center justify-center py-14">
                    <div className="relative w-12 h-12">
                        <div className="absolute inset-0 rounded-full border-2 border-cyan-400/20" />
                        <div className="absolute inset-0 rounded-full border-t-2 border-cyan-400 animate-spin" />
                        <div className="absolute inset-[5px] rounded-full border-t-2 border-cyan-300/50 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '0.8s' }} />
                    </div>
                    <div className="mt-5 flex flex-col items-center text-center gap-1">
                        <p className="text-[11px] font-bold tracking-[0.2em] text-cyan-400 uppercase animate-pulse">
                            🌐 Đang dựng thế giới...
                        </p>
                        <p className="text-[10px] text-cyan-600/70 italic">
                            AI đang phân tích cài đặt & chuẩn hoá dòng thời gian
                        </p>
                    </div>
                </div>
            )}

            {/* LOADING: CÁC PHASE CÒN LẠI */}
            {isLoading && apiPhase !== 5 && (
                <div className="flex flex-col items-center justify-center py-16">
                    {/* Spinner đa tầng, đổi màu theo phase */}
                    <div className="relative w-14 h-14">
                        {apiPhase === 3 ? (
                            <>
                                <div className="absolute inset-0 rounded-full border border-purple-500/10" />
                                <div className="absolute inset-0 rounded-full border-t-2 border-purple-400 animate-spin" />
                                <div className="absolute inset-[5px] rounded-full border-t-2 border-violet-300/50 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '0.8s' }} />
                                <div className="absolute inset-[10px] rounded-full border border-purple-500/20" />
                            </>
                        ) : apiPhase === 4 ? (
                            <>
                                <div className="absolute inset-0 rounded-full border border-sky-500/10" />
                                <div className="absolute inset-0 rounded-full border-t-2 border-sky-400 animate-spin" style={{ animationDuration: '1.2s' }} />
                                <div className="absolute inset-[5px] rounded-full border-t-2 border-cyan-300/50 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '0.9s' }} />
                                <div className="absolute inset-[10px] rounded-full border border-sky-500/20" />
                            </>
                        ) : apiPhase === 1 ? (
                            <>
                                <div className="absolute inset-0 rounded-full border border-violet-500/10" />
                                <div className="absolute inset-0 rounded-full border-t-2 border-violet-400 animate-spin" style={{ animationDuration: '1s' }} />
                                <div className="absolute inset-[5px] rounded-full border-t-2 border-purple-300/50 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '0.75s' }} />
                                <div className="absolute inset-[10px] rounded-full border border-violet-500/20" />
                            </>
                        ) : (
                            <>
                                <div className="absolute inset-0 rounded-full border border-emerald-500/10" />
                                <div className="absolute inset-0 rounded-full border-t-2 border-emerald-400 animate-spin" style={{ animationDuration: '1.1s' }} />
                                <div className="absolute inset-[5px] rounded-full border-t-2 border-green-300/50 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '0.8s' }} />
                                <div className="absolute inset-[10px] rounded-full border border-emerald-500/20" />
                            </>
                        )}
                    </div>

                    <div className="mt-5 flex flex-col items-center text-center gap-1">
                        {/* PHASE 3: XÚC XẮC */}
                        {apiPhase === 3 && (
                            <>
                                <p className="text-[11px] font-bold tracking-[0.2em] text-purple-400 uppercase animate-pulse">
                                    ⚡ Đang tính toán xúc xắc...
                                </p>
                                <p className="text-[10px] text-gray-500 italic">
                                    Mô phỏng vận may & kiểm tra bối cảnh
                                </p>
                            </>
                        )}

                        {/* PHASE 4 → 1 → 2: NHÃN 3 GIAI ĐOẠN */}
                        {apiPhase !== 3 && currentStory === '' && (
                            <div className="flex flex-col items-center gap-2 mt-2">
                                {/* Nhãn giai đoạn hiện tại */}
                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border backdrop-blur-sm
                                    transition-all duration-500
                                    ${apiPhase === 4
                                        ? 'bg-sky-900/40 border-sky-500/40 text-sky-300'
                                        : apiPhase === 1
                                            ? 'bg-violet-900/40 border-violet-500/40 text-violet-300'
                                            : apiPhase === 2
                                                ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-300'
                                                : 'bg-gray-800/40 border-gray-600/40 text-gray-400'}">
                                    <span className="text-sm animate-pulse">
                                        {apiPhase === 4 && '🌅'}
                                        {apiPhase === 1 && '✍️'}
                                        {apiPhase === 2 && '🔍'}
                                    </span>
                                    <span className="text-[11px] font-bold tracking-[0.15em] uppercase animate-pulse">
                                        {apiPhase === 4 && 'Đang vẽ phong cảnh & nhân vật...'}
                                        {apiPhase === 1 && 'Nhà văn đang chấp bút...'}
                                        {apiPhase === 2 && 'Kiểm toán viên đang đồng bộ...'}
                                    </span>
                                </div>
                                {/* Progress dots */}
                                <div className="flex items-center gap-2">
                                    <span className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${apiPhase >= 4 ? 'bg-sky-400 scale-125' : 'bg-gray-600'}`} />
                                    <span className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${apiPhase === 1 ? 'bg-violet-400 scale-125' : apiPhase === 2 ? 'bg-violet-400' : 'bg-gray-600'}`} />
                                    <span className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${apiPhase === 2 ? 'bg-emerald-400 scale-125 animate-pulse' : 'bg-gray-600'}`} />
                                </div>
                            </div>
                        )}
                    </div>
                </div>
)}
        </div>

        {!isLoading && (
            <div className={`p-4 md:p-6 rounded-3xl border mt-auto relative overflow-hidden transition-colors duration-500 ${lightMode ? 'bg-white/90 border-gray-200 shadow-sm' : 'bg-[#0d1220]/90 border-white/5 shadow-[0_-4px_30px_rgba(0,0,0,0.3)]'}`}>
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1/3 h-[1px] bg-gradient-to-r from-transparent via-indigo-500/50 to-transparent"></div>
                
                {choices.length > 0 && (
                    <div className="mb-6">
                        <h3 className={`text-[11px] uppercase tracking-[0.2em] font-bold mb-4 flex items-center gap-2 ${lightMode ? 'text-indigo-600' : 'text-indigo-400'}`}>
                            <span className="text-sm">⚖️</span> Lựa chọn của ngươi:
                        </h3>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                            {choices.map((choice, index) => {
                                // (FIX V15.4) TRỊ BỆNH CẮT CHỮ NGU NGỐC CỦA REGEX
                                // Thay vì dùng Regex mò mẫm từng dấu ngoặc rất dễ dính ngoặc lồng nhau (VD: "thông tin (lore)"),
                                // Ta sẽ "chém" dứt khoát từ vị trí bắt đầu của các từ khóa Rủi ro/Phần thưởng cho đến hết chuỗi!
                                let mainText = choice;
                                let subText = '';
                                
                                const analysisMatchRegex = /(?:\s*-\s*|\s+)?([([]\s*(?:Rủi ro|Tỷ lệ|Phần thưởng).*)$/i;
                                const match = choice.match(analysisMatchRegex);

                                if (match) {
                                    subText = match[1];
                                    mainText = choice.substring(0, match.index).trim();
                                    // Dọn rác dấu chấm thừa ở đuôi
                                    mainText = mainText.replace(/\s+\.$/, '').replace(/(?<!\.)\.\.$/, '.'); 
                                }

                                return (
                                <button key={index} onClick={() => handleChoice(choice)} className={`group relative w-full border py-3.5 px-5 rounded-2xl transition-all duration-200 text-left focus:outline-none flex flex-col justify-start ${lightMode ? 'bg-gray-50 hover:bg-indigo-50 border-gray-200 hover:border-indigo-300 text-gray-800 hover:shadow-[0_0_20px_rgba(99,102,241,0.1)]' : 'bg-[#0d1525]/80 hover:bg-[#111e35] border-white/6 hover:border-indigo-500/40 text-slate-300 hover:shadow-[0_0_20px_rgba(99,102,241,0.08)]'}`}>
                                    <div className="flex items-start gap-3 w-full">
                                        <span className={`font-black text-lg leading-none mt-0.5 ${lightMode ? 'text-indigo-600 group-hover:text-indigo-500' : 'text-indigo-500 group-hover:text-indigo-400'}`}>{index + 1}.</span>
                                        <div className="flex flex-col gap-1.5 w-full">
                                            <span className="font-medium leading-snug transition-all duration-300" style={{ fontSize: `${Math.max(12, appearance.fontSize - 1)}px` }}>{mainText}</span>
                                            {subText && <span className={`italic border-t pt-1.5 transition-all duration-300 ${lightMode ? 'text-orange-600/80 border-gray-200' : 'text-orange-300/70 border-white/5'}`} style={{ fontSize: `${Math.max(10, appearance.fontSize - 4)}px` }}>{subText}</span>}
                                        </div>
                                    </div>
                                </button>
                                )
                            })}
                        </div>
                    </div>
                )}

                {gameSettings.allowCustomActionInput && ( 
                    <div className="mb-2">
                        <label htmlFor="customActionInput" className={`block text-[10px] uppercase tracking-widest font-bold mb-2 ml-1 ${lightMode ? 'text-gray-600' : 'text-gray-500'}`}>Tự quyết định hành động:</label>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                id="customActionInput"
                                value={customActionInput}
                                onChange={(e) => setCustomActionInput(e.target.value)}
                                placeholder="Ví dụ: Rút kiếm tấn công, Quan sát kỹ xung quanh..."
                                className={`flex-grow p-3.5 border rounded-xl text-sm focus:outline-none focus:ring-1 transition-colors ${lightMode ? 'bg-gray-50 border-gray-200 text-gray-900 focus:border-indigo-400 focus:ring-indigo-400/30 placeholder-gray-400' : 'bg-[#060a14] border-white/6 text-slate-200 focus:border-indigo-500/60 focus:ring-indigo-500/20 placeholder-gray-600'}`}
                                onKeyPress={(e) => e.key === 'Enter' && handleCustomAction(customActionInput)}
                            />
                             <button
                                onClick={() => handleCustomAction(customActionInput)}
                                disabled={isLoading}
                                className={`font-bold py-3.5 px-6 rounded-xl shadow-sm transition-all disabled:opacity-50 text-sm ${lightMode ? 'bg-indigo-600 hover:bg-indigo-700 text-white' : 'bg-indigo-600/80 hover:bg-indigo-500 text-white border border-indigo-500/30'}`}
                            >
                                Thực Hiện
                            </button>
                        </div>
                    </div>
                )}
                 
                 <div className="flex justify-end mt-4 gap-2">
                    
                    <button 
                        onClick={handleRewriteLastTurn} 
                        disabled={isLoading || storyHistory.length === 0} 
                        className={`text-[11px] font-bold uppercase tracking-wider py-2 px-4 rounded-full transition-all disabled:opacity-40 flex items-center border ${lightMode ? 'text-purple-700 hover:text-purple-800 bg-purple-50 hover:bg-purple-100 border-purple-200' : 'text-purple-400/80 hover:text-purple-300 bg-purple-950/30 hover:bg-purple-900/40 border-purple-500/15'}`} 
                        title="Ép AI viết lại lượt vừa qua nếu bị lỗi hoặc không vừa ý"
                    >
                        <span className="mr-1.5 text-sm opacity-70">🔄</span> Viết Lại
                    </button>

                    <button onClick={() => setShowAuditModal(true)} disabled={isLoading} className={`text-[11px] font-bold uppercase tracking-wider py-2 px-4 rounded-full transition-all disabled:opacity-40 flex items-center border ${lightMode ? 'text-orange-700 hover:text-orange-800 bg-orange-50 hover:bg-orange-100 border-orange-200' : 'text-orange-400/80 hover:text-orange-300 bg-orange-950/30 hover:bg-orange-900/40 border-orange-500/15'}`} title="Ép AI nhả thẻ lệnh bị sót">
                        <span className="mr-1.5 text-sm opacity-70">📡</span> Radar Quét Thẻ
                    </button>
                    <button onClick={handleGenerateSuggestedActions} disabled={isGeneratingSuggestedActions || isLoading} className={`text-[11px] font-bold uppercase tracking-wider py-2 px-4 rounded-full transition-all disabled:opacity-40 flex items-center border ${lightMode ? 'text-teal-700 hover:text-teal-800 bg-teal-50 hover:bg-teal-100 border-teal-200' : 'text-teal-400/80 hover:text-teal-300 bg-teal-950/30 hover:bg-teal-900/40 border-teal-500/15'}`} title="AI Gợi Ý Hành Động">
                        {isGeneratingSuggestedActions ? <span className="w-3 h-3 border-2 border-t-transparent border-teal-400 rounded-full animate-spin mr-1.5"></span> : <span className="mr-1.5 text-sm opacity-70">💡</span>}
                        Hỏi Ý Kiến AI
                    </button>
                </div>
            </div>
        )}
         {isLoading && choices.length === 0 && currentStory !== '' && ( 
            <div className="text-center py-6">
                <div className="w-8 h-8 border-t-2 border-b-2 border-indigo-500 rounded-full animate-spin mx-auto opacity-70"></div>
            </div>
        )}
        {showTimelineModal && (
    <TimelineModal
        show={showTimelineModal}
        onClose={() => setShowTimelineModal(false)}
        storyHistory={storyHistory}
        worldEvents={knowledgeBase.worldEvents}
        onJumpToStoryIndex={jumpToStoryIndex}
        fetchAiSummary={fetchGenericGeminiText}
        aiSummaries={aiSummaries}
        setAiSummaries={setAiSummaries}
    />
)}
    </div>
    );

};

const LoadGameModal = ({ savedGames, loadGame, setShowLoadGameModal, setConfirmationModal, userId, setModalMessage }) => (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col border border-blue-500/30">
        <h2 className="text-2xl font-bold text-blue-400 mb-4">💾 Tải Game Đã Lưu</h2>
        {savedGames.length === 0 ? (
          <p className="text-gray-500 font-medium text-center py-6">Ngươi chưa có cuộc phiêu lưu nào được lưu lại.</p>
        ) : (
          <div className="overflow-y-auto space-y-3 pr-2 scrollbar-thin scrollbar-thumb-blue-500/50 scrollbar-track-transparent">
            {savedGames.map(game => {
              const gamePersonality = game.settings?.characterPersonality;
              const gameCustomPersonality = game.settings?.customCharacterPersonality;
              const displayedPersonality = gamePersonality === 'Tùy chỉnh...' ? gameCustomPersonality?.trim() || "Chưa rõ" : gamePersonality || "Chưa rõ";
              return (
              <div key={game.id} className="bg-[#161B29] p-4 rounded-xl border border-[#2E3C56] hover:border-blue-500/50 transition-all shadow-sm">
                <h3 className="text-lg font-bold text-green-400 truncate" title={game.settings?.theme}>{game.settings?.theme || "Game Chưa Có Tên"}</h3>
                <p className="text-sm text-gray-300 mt-1">Nhân vật: <span className="font-semibold text-white">{game.settings?.characterName || "N/A"}</span></p>
                <p className="text-xs text-gray-400 mt-0.5">Tính cách: {displayedPersonality}</p>
                {game.settings?.useCharacterGoal && game.settings?.characterGoal && (
                    <p className="text-xs text-rose-300/80 truncate mt-0.5" title={`Mục tiêu: ${game.settings.characterGoal}`}>
                        Mục tiêu: {game.settings.characterGoal}
                    </p>
                )}
                <div className="flex justify-between items-end mt-2">
                    <p className="text-[11px] text-gray-500">
                    Lần cập nhật cuối: {game.updatedAt && typeof game.updatedAt.toDate === 'function' ? new Date(game.updatedAt.toDate()).toLocaleString('vi-VN') : "Đang xử lý..."}
                    </p>
                    <p className="text-[11px] text-gray-500">Độ khó: {game.settings?.difficulty || "Không rõ"}</p>
                </div>
                <div className="mt-4 flex space-x-2">
                    <button onClick={() => loadGame(game)} className="flex-1 bg-blue-600/80 hover:bg-blue-500 text-white font-bold py-2.5 px-3 rounded-lg text-sm shadow-md transition-all">
                    ▶ Tiếp Tục
                    </button>
                    <button onClick={() => {
                        setConfirmationModal({
                            show: true, title: 'Xác Nhận Xóa Game', content: `Bạn có chắc chắn muốn xóa game "${game.settings?.theme || game.id}" không? Hành động này không thể hoàn tác.`,
                            onConfirm: async () => {
                                try {
                                    await deleteDoc(doc(db, `artifacts/${appId}/users/${userId}/games`, game.id));
                                    setModalMessage({ show: true, title: 'Đã Xóa', content: `Game "${game.settings?.theme || game.id}" đã được xóa.`, type: 'success' });
                                } catch (error) {
                                    setModalMessage({ show: true, title: 'Lỗi Xóa Game', content: `Không thể xóa game: ${error.message}`, type: 'error' });
                                }
                            },
                            confirmText: "Xóa Game", cancelText: "Hủy Bỏ"
                        });
                    }}
                    className="bg-red-600/80 hover:bg-red-500 text-white font-bold py-2 px-3 rounded-lg text-sm shadow-md transition-all">
                    🗑️ Xóa
                    </button>
                </div>
              </div>
            )})}
          </div>
        )}
        <button onClick={() => setShowLoadGameModal(false)} className="mt-6 w-full bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-gray-200 font-bold uppercase tracking-widest py-3 px-4 rounded-xl transition-all shadow-md">
          Đóng
        </button>
      </div>
    </div>
  );

const MessageModal = ({ show, title, content, type, onClose }) => {
    if (!show) return null;
    let titleColor = 'text-blue-400', icon = 'ℹ️', borderColor = 'border-blue-500/30';
    if (type === 'error') { titleColor = 'text-red-400'; icon = '⚠️'; borderColor = 'border-red-500/30'; } 
    else if (type === 'success') { titleColor = 'text-green-400'; icon = '✅'; borderColor = 'border-green-500/30'; }

    return (
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[120]"> 
        <div className={`bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-md border ${borderColor}`}>
          <div className="flex items-center mb-4">
            <span className="text-2xl mr-3">{icon}</span>
            <h3 className={`text-xl font-bold ${titleColor}`}>{title}</h3>
          </div>
          <p className="text-gray-300 mb-6 whitespace-pre-line leading-relaxed">{content}</p>
          <button onClick={onClose} className="w-full bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-gray-200 font-bold uppercase tracking-widest py-3 px-4 rounded-xl transition-all shadow-md">
            Đã hiểu
          </button>
        </div>
      </div>
    );
};

const ConfirmationModal = ({ show, title, content, onConfirm, onCancel, confirmText = "Xác nhận", cancelText = "Hủy", setConfirmationModal: localSetConfirmationModal }) => {
    if (!show) return null;
    const isDanger = confirmText.toLowerCase().includes("xóa");
    return (
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[100]"> 
        <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-md border border-yellow-500/30">
          <div className="flex items-center mb-4">
            <span className="text-2xl mr-3">⚠️</span>
            <h3 className="text-xl font-bold text-yellow-400">{title}</h3>
          </div>
          <p className="text-gray-300 mb-6 whitespace-pre-line leading-relaxed">{content}</p>
          <div className="flex flex-col sm:flex-row space-y-3 sm:space-y-0 sm:space-x-3">
            <button onClick={() => { onConfirm(); localSetConfirmationModal(prev => ({ ...prev, show: false })); }} className={`flex-1 text-white font-bold py-3 px-4 rounded-xl shadow-md transition-all ${isDanger ? 'bg-red-600/80 hover:bg-red-500' : 'bg-green-600/80 hover:bg-green-500'}`}>
              {confirmText}
            </button>
            <button onClick={() => { if (onCancel) onCancel(); localSetConfirmationModal(prev => ({ ...prev, show: false })); }} className="flex-1 bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-gray-200 font-bold py-3 px-4 rounded-xl transition-all shadow-md">
              {cancelText}
            </button>
          </div>
        </div>
      </div>
    );
};

const SuggestionsModal = ({ show, title, suggestions, onSelect, onClose, isLoading }) => {
    if (!show) return null;
    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[70]">
            <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-md border border-pink-500/30">
                <h3 className="text-lg font-bold text-pink-400 mb-4 flex items-center uppercase tracking-wide">
                    <span className="mr-2">💡</span> {title}
                </h3>
                {isLoading ? (
                    <div className="flex flex-col justify-center items-center py-8">
                        <div className="w-8 h-8 border-4 border-t-transparent border-pink-400 rounded-full animate-spin"></div>
                        <p className="mt-3 text-xs tracking-widest text-pink-300/80 uppercase font-semibold">Đang tạo gợi ý...</p>
                    </div>
                ) : suggestions.length > 0 ? (
                    <ul className="space-y-2 max-h-60 overflow-y-auto scrollbar-thin scrollbar-thumb-pink-500/50 scrollbar-track-transparent">
                        {suggestions.map((suggestion, index) => (
                            <li key={index}>
                                <button onClick={() => { onSelect(suggestion); onClose(); }} className="w-full text-left p-3.5 bg-[#161B29] border border-[#2E3C56] hover:border-pink-500/50 hover:bg-[#1D2438] rounded-xl text-slate-200 transition-all shadow-sm">
                                    {suggestion}
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-gray-500 font-medium text-center py-6">Không có gợi ý nào được tạo ra.</p>
                )}
                <button onClick={onClose} className="mt-4 w-full bg-[#1A233A] hover:bg-[#232F4C] text-white font-bold py-3 px-4 rounded-xl transition-all border border-white/5 shadow-md uppercase tracking-widest text-sm">
                    Đóng
                </button>
            </div>
        </div>
    );
};

// [BƯỚC 1.2 - MẢNH 1] THIẾT KẾ LẠI GIAO DIỆN MEMORY MODAL 2 TAB
const MemoryModal = ({ 
    show, onClose, memories, worldEvents, // (MỚI) Thêm prop worldEvents
    togglePinMemory, clearAllMemories, handleDeleteMemory, 
    handleDeleteWorldEvent, handleSummarizeWorldEvents, isSummarizingWorld, // (MỚI) Các prop cho Biên Niên Sử
    handleUpgradeMemory, handleAddManualMemory, handleEditMemory, 
    handleSummarizeUnpinnedMemories, isSummarizingMemories 
}) => {
    const [activeTab, setActiveTab] = useState('personal'); // (MỚI) State quản lý Tab
    const [newMemoryText, setNewMemoryText] = useState('');
    const [editingId, setEditingId] = useState(null);
    const [editContent, setEditText] = useState('');

    if (!show) return null;

    const onAddNew = () => {
        if (newMemoryText.trim()) {
            handleAddManualMemory(newMemoryText);
            setNewMemoryText('');
        }
    };

    const startEdit = (mem) => {
        setEditingId(mem.id);
        setEditText(mem.content);
    };

    const saveEdit = (id) => {
        handleEditMemory(id, editContent);
        setEditingId(null);
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[100]">
            <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col border border-blue-500/30">
                <div className="flex justify-between items-center mb-5">
                    <h2 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-400 flex items-center gap-2">
                        <span className="text-3xl text-white">🧠</span> Trung Tâm Ký Ức
                    </h2>
                    {activeTab === 'personal' && (
                        <div className="flex gap-2">
                            <button 
                                onClick={handleSummarizeUnpinnedMemories} 
                                disabled={isSummarizingMemories}
                                className="bg-[#2E3C56] hover:bg-purple-600 disabled:bg-gray-600 text-white font-bold py-2 px-3 rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5 border border-white/5"
                                title="Tóm tắt các ký ức chưa ghim để tiết kiệm bộ nhớ cho AI"
                            >
                                {isSummarizingMemories ? <span className="animate-spin text-sm leading-none">⏳</span> : <span className="text-sm">🤖</span>}
                                AI Tóm Tắt
                            </button>
                            <button onClick={clearAllMemories} className="bg-red-600/20 hover:bg-red-500 text-red-400 hover:text-white font-bold py-2 px-3 rounded-xl text-xs shadow-md transition-all border border-red-500/30">
                                🗑️ Xóa Tất Cả Tạm
                            </button>
                        </div>
                    )}
                </div>

                {/* --- THANH ĐIỀU HƯỚNG TAB --- */}
                <div className="flex space-x-2 bg-black/40 rounded-xl p-1.5 mb-4 border border-white/5">
                    <button
                        onClick={() => setActiveTab('personal')}
                        className={`flex-1 py-2.5 px-4 text-sm font-bold uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2 ${activeTab === 'personal' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md' : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'}`}
                    >
                        <span className="opacity-80">👤</span> Ký Ức Nhân Vật
                    </button>
                    <button
                        onClick={() => setActiveTab('world')}
                        className={`flex-1 py-2.5 px-4 text-sm font-bold uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2 ${activeTab === 'world' ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md' : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'}`}
                    >
                        <span className="opacity-80">🌍</span> Thế Giới Tiếp Diễn
                    </button>
                </div>

                <div className="overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-blue-500/50 scrollbar-track-transparent flex-grow flex flex-col">
                    {/* --- NỘI DUNG TAB 1: KÝ ỨC CÁ NHÂN --- */}
                    {activeTab === 'personal' && (
                        <>
                            <div className="mb-4 flex gap-2 flex-shrink-0">
                                <input 
                                    type="text" 
                                    value={newMemoryText}
                                    onChange={(e) => setNewMemoryText(e.target.value)}
                                    onKeyPress={(e) => e.key === 'Enter' && onAddNew()}
                                    placeholder="AI quên ghi nhớ? Tự nhập tay vào đây..." 
                                    className="flex-grow p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-blue-500 focus:border-blue-500 text-sm"
                                />
                                <button onClick={onAddNew} className="bg-blue-600/80 hover:bg-blue-500 text-white font-bold py-2 px-4 rounded-xl text-sm transition-colors whitespace-nowrap shadow-md">
                                    ➕ Tự Thêm
                                </button>
                            </div>

                            <div className="space-y-3 flex-grow">
                                {memories.length === 0 ? (
                                    <p className="text-gray-500 font-medium text-center py-10 bg-[#161B29] rounded-xl border border-dashed border-[#2E3C56]">Chưa có ký ức cá nhân nào.</p>
                                ) : (
                                    memories.map(memory => (
                                        <div key={memory.id} className={`p-3.5 rounded-xl transition-colors shadow-sm flex justify-between items-start gap-3 border ${memory.pinned ? 'bg-blue-900/20 border-blue-500/50' : 'bg-[#161B29] border-[#2E3C56]'}`}>
                                            {editingId === memory.id ? (
                                                <div className="flex-1 flex flex-col gap-2">
                                                    <textarea 
                                                        value={editContent}
                                                        onChange={(e) => setEditText(e.target.value)}
                                                        className="w-full p-2 bg-[#0B0F19] text-white rounded border border-blue-400 text-sm focus:outline-none"
                                                        rows="2"
                                                    />
                                                    <div className="flex gap-2">
                                                        <button onClick={() => saveEdit(memory.id)} className="text-xs bg-green-600 hover:bg-green-500 px-3 py-1.5 rounded-lg text-white font-bold shadow-sm">Lưu</button>
                                                        <button onClick={() => setEditingId(null)} className="text-xs bg-gray-600 hover:bg-gray-500 px-3 py-1.5 rounded-lg text-white font-bold shadow-sm">Hủy</button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="flex-1">
                                                    {memory.pinned && <span className="inline-block text-[9px] uppercase tracking-widest font-bold bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded border border-blue-500/30 mb-1.5">Đã Ghim</span>}
                                                    <p className="text-[13px] text-gray-200 whitespace-pre-line leading-relaxed">{memory.content}</p>
                                                </div>
                                            )}
                                            
                                            {editingId !== memory.id && (
                                                <div className="flex items-center gap-1.5 flex-shrink-0 flex-col sm:flex-row">
                                                    <button
                                                        onClick={() => startEdit(memory)}
                                                        className="py-1 px-2.5 rounded-lg text-xs font-bold transition-colors bg-[#2E3C56] hover:bg-gray-500 text-white"
                                                        title="Sửa nội dung"
                                                    >
                                                        ✏️
                                                    </button>
                                                    <button
                                                        onClick={() => handleUpgradeMemory(memory.id)}
                                                        className="py-1 px-2.5 rounded-lg text-xs font-bold transition-colors bg-amber-600/80 hover:bg-amber-500 text-white"
                                                        title="Nâng cấp thành Ký Ức Cốt Lõi (Không thể hoàn tác)"
                                                    >
                                                        🌟
                                                    </button>
                                                    <button
                                                        onClick={() => togglePinMemory(memory.id)}
                                                        className={`py-1 px-2.5 rounded-lg text-xs font-bold transition-colors ${memory.pinned ? 'bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_10px_rgba(245,158,11,0.3)]' : 'bg-[#2E3C56] hover:bg-gray-500 text-white'}`}
                                                        title={memory.pinned ? 'Bỏ ghim' : 'Ghim ký ức này'}
                                                    >
                                                        {memory.pinned ? '✅' : '📌'}
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteMemory(memory.id)}
                                                        className="bg-red-600/20 hover:bg-red-500 text-red-400 hover:text-white border border-red-500/30 font-bold py-1 px-2.5 rounded-lg text-xs transition-colors"
                                                        title="Xóa ký ức này"
                                                    >
                                                        🗑️
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    ))
                                )}
                            </div>
                        </>
                    )}

                    {/* --- NỘI DUNG TAB 2: THẾ GIỚI TIẾP DIỄN --- */}
                    {activeTab === 'world' && (
                        <div className="flex flex-col h-full">
                            <div className="flex justify-between items-center mb-4">
                                <p className="text-[12px] text-amber-200/80 italic">Đây là những biến động của thế giới bên ngoài, không chịu sự can thiệp trực tiếp của nhân vật chính.</p>
                                <button 
                                    onClick={handleSummarizeWorldEvents} 
                                    disabled={isSummarizingWorld || !worldEvents || worldEvents.length < 2}
                                    className="bg-amber-600/80 hover:bg-amber-500 disabled:bg-gray-600 text-white font-bold py-2 px-3 rounded-lg text-xs shadow-md transition-all flex items-center gap-1.5 border border-amber-500/30"
                                    title="Gộp các sự kiện rải rác thành Biên Niên Sử chung để giảm tải bộ nhớ AI"
                                >
                                    {isSummarizingWorld ? <span className="animate-spin text-sm leading-none">⏳</span> : <span className="text-sm">📜</span>}
                                    Đúc Kết Lịch Sử
                                </button>
                            </div>
                            
                            <div className="space-y-3 flex-grow">
                                {(!worldEvents || worldEvents.length === 0) ? (
                                    <p className="text-gray-500 font-medium text-center py-10 bg-[#161B29] rounded-xl border border-dashed border-[#2E3C56]">Chưa có biến động nào ở nơi khác.</p>
                                ) : (
                                    worldEvents.map(event => {
                                        // (FIX 2.4) Bộ nắn màu UI dựa trên tên sự kiện
                                        let themeConfig = {
                                            gradient: "from-amber-900/20 to-orange-900/10", borderMain: "border-amber-500", borderSub: "border-amber-500/20",
                                            titleColor: "text-amber-400", textColor: "text-amber-100/90", icon: "🌍"
                                        };
                                        
                                        const lowerName = (event.event_name || '').toLowerCase();
                                        if (lowerName.includes('hiểm nguy') || lowerName.includes('danger') || lowerName.includes('âm mưu') || lowerName.includes('diệt') || lowerName.includes('chiến')) {
                                            themeConfig = {
                                                gradient: "from-rose-900/30 to-red-900/10", borderMain: "border-rose-600", borderSub: "border-rose-500/20",
                                                titleColor: "text-rose-400", textColor: "text-rose-100/90", icon: "☠️"
                                            };
                                        } else if (lowerName.includes('tương tư') || lowerName.includes('romance') || lowerName.includes('tình cảm')) {
                                            themeConfig = {
                                                gradient: "from-fuchsia-900/20 to-pink-900/10", borderMain: "border-fuchsia-500", borderSub: "border-fuchsia-500/20",
                                                titleColor: "text-fuchsia-400", textColor: "text-fuchsia-100/90", icon: "🌸"
                                            };
                                        } else if (lowerName.includes('bí ẩn') || lowerName.includes('mystery') || lowerName.includes('biên niên sử') || lowerName.includes('lịch sử')) {
                                            themeConfig = {
                                                gradient: "from-purple-900/30 to-indigo-900/10", borderMain: "border-purple-500", borderSub: "border-purple-500/20",
                                                titleColor: "text-purple-400", textColor: "text-purple-100/90", icon: "📜"
                                            };
                                        }

                                        return (
    <div key={event.id} className={`p-4 rounded-xl shadow-sm flex justify-between items-start gap-3 bg-gradient-to-r ${themeConfig.gradient} border-l-4 ${themeConfig.borderMain} border-t border-r border-b ${themeConfig.borderSub}`}>
        <div className="flex-1">
            <h4 className={`${themeConfig.titleColor} font-bold text-[13px] mb-1.5 uppercase tracking-wider flex items-center gap-2`}>
                <span className="text-base drop-shadow-md">{themeConfig.icon}</span> {event.event_name}
            </h4>
            {event.macroOutcome && (
                <p className="text-[13px] text-blue-200/90 leading-relaxed mt-1">
                    🌍 <strong>Hệ quả vĩ mô:</strong> {event.macroOutcome}
                </p>
            )}
            {/* Hệ quả vi mô - luôn hiển thị */}
<p className="text-[12px] text-purple-300/80 leading-relaxed mt-1">
    🔍 <strong>Hệ quả vi mô:</strong> {event.microOutcome || 'Không có hệ quả vi mô rõ rệt'}
</p>

            <p className="text-[10px] text-amber-500/70 mt-2">
                {event.status ? event.status.charAt(0).toUpperCase() + event.status.slice(1) : ''}
            </p>
        </div>
        <button
            onClick={() => handleDeleteWorldEvent(event.id)}
            className="bg-red-600/20 hover:bg-red-500 text-red-400 hover:text-white font-bold p-2 rounded-lg text-xs transition-colors border border-red-500/30 flex-shrink-0"
            title="Xóa sự kiện này"
        >
            🗑️
        </button>
    </div>
);
                                    })
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <button onClick={onClose} className="mt-5 w-full bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-gray-200 font-bold uppercase tracking-widest py-3.5 px-4 rounded-xl transition-all shadow-md">
                    Đóng Trung Tâm Ký Ức
                </button>
            </div>
        </div>
    );
};

// (SỬA ĐỔI HOÀN TẤT) - TÁCH MODAL THÀNH 2 TAB VÀ THÊM GIAO DIỆN TỪ ĐIỂN
const WorldKnowledgeModal = ({ 
    show, onClose, worldKnowledge, encyclopedia, 
    addRule, updateRule, toggleRule, deleteRule, handleSaveKnowledgeToFile, handleLoadKnowledgeFromFile, 
    addEncyclopediaEntry, updateEncyclopediaEntry, deleteEncyclopediaEntry, handleSaveEncyclopediaToFile, handleLoadEncyclopediaFromFile,
    isFanfiction, fanfictionIP, onUpdateFanfictionIP, onToggleFanfiction 
}) => {
    const [activeTab, setActiveTab] = useState('rules');
    
    // Khai báo Hook an toàn
    const knowledgeFileInputRef = useRef(null);
    const encyclopediaFileInputRef = useRef(null);

    if (!show) return null;

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[100]">
            <div className="bg-[#0B0F19] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col border border-green-500/30 overflow-hidden">
                <div className="p-3 border-b border-white/10 bg-[#121826]">
                    <div className="flex space-x-2 bg-black/40 rounded-xl p-1.5">
                        <button onClick={() => setActiveTab('rules')} className={`flex-1 py-2 px-4 text-sm font-bold uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2 ${activeTab === 'rules' ? 'bg-gradient-to-r from-green-600 to-teal-600 text-white shadow-md' : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'}`}>
                            <span>⚖️</span> Luật Tạm Thời
                        </button>
                        <button onClick={() => setActiveTab('encyclopedia')} className={`flex-1 py-2 px-4 text-sm font-bold uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2 ${activeTab === 'encyclopedia' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md' : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'}`}>
                            <span>📖</span> Từ Điển Bách Khoa
                        </button>
                    </div>
                </div>

                <div className="overflow-y-auto flex-grow p-4 md:p-6 scrollbar-thin scrollbar-thumb-gray-500/50 scrollbar-track-transparent">
                    {activeTab === 'rules' && (
                        <>
                            {/* --- KHỐI CHUYỂN ĐỔI MAP / PHI THĂNG --- */}
                            {isFanfiction ? (
                                <div className="bg-indigo-900/20 p-4 rounded-xl border border-indigo-500/30 mb-4 shadow-inner relative">
                                    <button onClick={onToggleFanfiction} className="absolute top-2 right-2 text-[10px] text-indigo-400/50 hover:text-red-400 font-bold uppercase">Tắt Chế Độ Này</button>
                                    <label className="block text-sm font-bold text-indigo-300 mb-2 uppercase tracking-wide">
                                        🌌 Sân Khấu Hiện Tại (Nguyên Tác/IP):
                                    </label>
                                    <div className="flex gap-2">
                                        <input 
                                            type="text" value={fanfictionIP || ''} onChange={(e) => onUpdateFanfictionIP(e.target.value)} placeholder="VD: Naruto, Phong Vân, Hồng Hoang..."
                                            className="flex-grow p-2.5 bg-[#161B29] border border-indigo-500/50 rounded-lg text-white focus:ring-indigo-500 focus:border-indigo-500 text-sm shadow-sm transition-colors"
                                        />
                                    </div>
                                    <p className="text-[11px] text-indigo-200/70 mt-2 italic leading-relaxed">
                                        💡 <strong>Gợi ý Phi Thăng:</strong> Bạn có thể đổi tên nguyên tác ngay tại đây. Sau khi đổi, hãy ra lệnh cho nhân vật kiểu như *"Ta xé rách hư không bay lên [Tên Map Mới]"*, AI sẽ tự động điều chỉnh độ khó và bối cảnh cho phù hợp.
                                    </p>
                                </div>
                            ) : (
                                <button onClick={onToggleFanfiction} className="w-full mb-4 bg-indigo-900/20 hover:bg-indigo-800/40 border border-indigo-500/30 text-indigo-300 font-bold py-2.5 rounded-xl text-sm transition-all shadow-sm flex items-center justify-center gap-2">
                                    <span>🌌</span> Mở Khóa Chế Độ Xuyên Không / Phi Thăng
                                </button>
                            )}
                            
                            <div className="bg-green-900/20 text-green-200/80 text-xs p-3 rounded-xl border border-green-500/20 mb-4 leading-relaxed font-medium">
                                <strong>Gợi ý:</strong> Chỉ nên thêm các quy tắc tạm thời hoặc tình huống mới phát sinh tại đây (VD: "Trong hang động này, ma thuật lửa bị yếu đi").
                            </div>
                            <div className="space-y-3">
                                {worldKnowledge.length === 0 ? (
                                    <p className="text-gray-500 font-medium text-center py-6">Chưa có luật lệ hay ghi chú nào được thêm vào.</p>
                                ) : (
                                    worldKnowledge.map((rule) => (
                                        <div key={rule.id} className="p-3 bg-[#161B29] rounded-xl flex items-start gap-3 border border-[#2E3C56]">
                                            <textarea
                                                value={rule.content} onChange={(e) => updateRule(rule.id, e.target.value)} placeholder="Nhập luật lệ hoặc ghi chú thế giới..."
                                                className="flex-grow bg-[#0B0F19] text-white p-2.5 rounded-lg text-sm border border-[#2E3C56] focus:ring-green-500 focus:border-green-500 transition-colors" rows="2"
                                            />
                                            <div className="flex flex-col gap-2">
                                                <button onClick={() => toggleRule(rule.id)} className={`py-1.5 px-3 text-xs rounded-lg font-bold transition-all shadow-sm ${rule.enabled ? 'bg-green-600/80 hover:bg-green-500 text-white' : 'bg-gray-600 hover:bg-gray-500 text-white'}`}>
                                                    {rule.enabled ? '✅ Bật' : '⚫ Tắt'}
                                                </button>
                                                <button onClick={() => deleteRule(rule.id)} className="bg-red-600/80 hover:bg-red-500 text-white font-bold py-1.5 px-3 rounded-lg text-xs shadow-sm transition-all">
                                                    🗑️ Xóa
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
                                <button onClick={addRule} className="bg-green-600/80 hover:bg-green-500 text-white font-bold py-2 px-4 rounded-xl shadow-md transition-colors text-sm">➕ Thêm Luật Mới</button>
                                <button onClick={handleSaveKnowledgeToFile} className="bg-sky-600/80 hover:bg-sky-500 text-white font-bold py-2 px-4 rounded-xl shadow-md transition-colors text-sm">💾 Lưu ra Tệp</button>
                                <button onClick={() => knowledgeFileInputRef.current.click()} className="bg-orange-600/80 hover:bg-orange-500 text-white font-bold py-2 px-4 rounded-xl shadow-md transition-colors text-sm">📂 Tải từ Tệp</button>
                                <input type="file" ref={knowledgeFileInputRef} onChange={handleLoadKnowledgeFromFile} accept=".json" className="hidden" />
                            </div>
                        </>
                    )}

                    {activeTab === 'encyclopedia' && (
                        <>
                            <div className="bg-blue-900/20 text-blue-200/80 text-xs p-3 rounded-xl border border-blue-500/20 mb-4 leading-relaxed font-medium">
                                <strong>Từ Điển RAG (Mới):</strong> AI sẽ CHỈ đọc thông tin của nhân vật/khái niệm này NẾU bạn vô tình nhắc đến từ khóa của họ trong hành động. Cực kỳ tiết kiệm bộ nhớ, chống ảo giác 100%.<br/>
                                <span className="text-yellow-400">Cách dùng:</span> Nhập từ khóa cách nhau bằng dấu phẩy (VD: <i>Shigure, Kousaka Shigure, Vũ khí sư phụ</i>).
                            </div>
                            <div className="space-y-4">
                                {(!encyclopedia || encyclopedia.length === 0) ? (
                                    <p className="text-gray-500 font-medium text-center py-6">Từ điển đang trống. Hãy thêm các khái niệm hoặc tải từ tệp JSON.</p>
                                ) : (
                                    encyclopedia.map((entry) => (
                                        <div key={entry.id} className="p-3 bg-[#161B29] rounded-xl flex flex-col gap-2 border border-[#2E3C56]">
                                            <div className="flex gap-2 items-start">
                                                <div className="flex-grow flex flex-col gap-2">
                                                    <input 
                                                        type="text" value={entry.keys} onChange={(e) => updateEncyclopediaEntry(entry.id, { keys: e.target.value })}
                                                        placeholder="Từ khóa (VD: Shigure, Ma Kensei...)"
                                                        className="w-full bg-[#0B0F19] text-sky-300 font-bold p-2 rounded-lg text-sm border border-[#2E3C56] focus:ring-blue-500 focus:border-blue-500 transition-colors"
                                                    />
                                                    <textarea
                                                        value={entry.content} onChange={(e) => updateEncyclopediaEntry(entry.id, { content: e.target.value })}
                                                        placeholder="Mô tả chuẩn xác (ngắn gọn) về nhân vật/khái niệm này..."
                                                        className="w-full bg-[#0B0F19] text-gray-200 p-2 rounded-lg text-sm border border-[#2E3C56] focus:ring-blue-500 focus:border-blue-500 transition-colors" rows="3"
                                                    />
                                                </div>
                                                <button onClick={() => deleteEncyclopediaEntry(entry.id)} className="bg-red-600/80 hover:bg-red-500 text-white font-bold py-2 px-3 rounded-lg text-xs shadow-sm transition-all self-stretch">
                                                    🗑️ Xóa
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
                                <button onClick={addEncyclopediaEntry} className="bg-blue-600/80 hover:bg-blue-500 text-white font-bold py-2 px-4 rounded-xl shadow-md transition-colors text-sm">➕ Thêm Mục Mới</button>
                                <button onClick={handleSaveEncyclopediaToFile} className="bg-sky-600/80 hover:bg-sky-500 text-white font-bold py-2 px-4 rounded-xl shadow-md transition-colors text-sm">💾 Lưu Từ Điển</button>
                                <button onClick={() => encyclopediaFileInputRef.current.click()} className="bg-orange-600/80 hover:bg-orange-500 text-white font-bold py-2 px-4 rounded-xl shadow-md transition-colors text-sm">📂 Nạp Từ Điển JSON</button>
                                <input type="file" ref={encyclopediaFileInputRef} onChange={handleLoadEncyclopediaFromFile} accept=".json" className="hidden" />
                            </div>
                        </>
                    )}
                </div>
                <div className="p-4 border-t border-white/10 bg-[#121826]">
                    <button onClick={onClose} className="w-full bg-[#1A233A] hover:bg-[#232F4C] text-white font-bold uppercase tracking-widest py-3 px-4 rounded-xl border border-white/5 shadow-md transition-colors text-sm">
                        Đóng Quyển Trục
                    </button>
                </div>
            </div>
        </div>
    );
};

const EditXungHoModal = ({ show, onClose, npc, onSave }) => {
    const [xungHoData, setXungHoData] = useState({ player: '', npc: '' });

    useEffect(() => {
        if (npc) { setXungHoData({ player: npc.XungHoPlayer || '', npc: npc.XungHoNPC || '' }); }
    }, [npc]);

    if (!show || !npc) return null;

    const handleSave = () => { onSave(npc.Name, xungHoData); onClose(); };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[110]">
            <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-md border border-cyan-500/30">
                <h3 className="text-xl font-bold text-cyan-400 mb-5">Chỉnh Sửa Xưng Hô: {npc.Name}</h3>
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Bạn gọi họ:</label>
                        <input
                            type="text"
                            value={xungHoData.player}
                            onChange={(e) => setXungHoData(prev => ({ ...prev, player: e.target.value }))}
                            className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-cyan-500 focus:border-cyan-500 text-sm"
                            placeholder="VD: Tiền bối, Đại nhân..."
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Họ gọi bạn:</label>
                        <input
                            type="text"
                            value={xungHoData.npc}
                            onChange={(e) => setXungHoData(prev => ({ ...prev, npc: e.target.value }))}
                            className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-cyan-500 focus:border-cyan-500 text-sm"
                            placeholder="VD: Tiểu tử, Ngươi..."
                        />
                    </div>
                </div>
                <div className="flex justify-end gap-3 mt-6 pt-5 border-t border-white/10">
                    <button onClick={onClose} className="py-2.5 px-5 bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-gray-200 font-bold rounded-xl shadow-md transition-colors text-sm">Hủy</button>
                    <button onClick={handleSave} className="py-2.5 px-5 bg-cyan-600/80 hover:bg-cyan-500 text-white font-bold rounded-xl shadow-md transition-colors text-sm">Lưu Thay Đổi</button>
                </div>
            </div>
        </div>
    );
};

const EditNpcModal = ({ show, onClose, npc, onSave, onAiGenerate, isGeneratingLore }) => {
    const [formData, setFormData] = useState({ Name: '', Description: '', TrueEgo: '', Persona: '', StateOfMind: '', Boundaries: '', Goal: '', Beliefs: '', Plan: '', HeightCm: '', Age: '', Occupation: '' });

    useEffect(() => {
        if (npc) {
            setFormData({
                Name: npc.Name || '',
                Description: npc.Description || '', 
                TrueEgo: npc.TrueEgo || npc.Personality || '', 
                Persona: npc.Persona || '', 
                StateOfMind: npc.StateOfMind || '',
                Boundaries: npc.Boundaries || '',
                Goal: npc.Goal || '', Beliefs: npc.Beliefs || '',
                // (FIX CHÍ MẠNG 1): Bao dung cả Chuỗi (String) từ AI thay vì vứt sọt rác!
                Plan: Array.isArray(npc.Plan) ? npc.Plan.map(p => p.text).join('; ') : (typeof npc.Plan === 'string' ? npc.Plan : ''),
                HeightCm: npc.HeightCm || npc.heightCm || '',
                Age: npc.Age || npc.age || '',
                Occupation: npc.Occupation || npc.occupation || ''
            });
        }
    }, [npc]); 

    if (!show || !npc) return null;

    const handleChange = (e) => { const { name, value } = e.target; setFormData(prev => ({ ...prev, [name]: value })); };

    const handleAiFill = async () => { 
        if (onAiGenerate) { 
            // Truyền nguyên cục NPC để hàm Generate có đủ dữ liệu Array
            const aiResult = await onAiGenerate(npc); 
            if (aiResult) {
                setFormData(prev => {
                    // (FIX CHÍ MẠNG 3): Chống Crash Đen Màn Hình do AI trả về Array thay vì String
                    const safePlanStr = Array.isArray(aiResult.Plan) ? aiResult.Plan.join('; ') : (aiResult.Plan ? String(aiResult.Plan) : "");
                    const isNewPlanTrash = !safePlanStr || safePlanStr.trim() === "" || safePlanStr.toLowerCase().includes("nobita");
                    
                    return {
                        ...prev,
                        Description: aiResult.Description || prev.Description,
                        TrueEgo: aiResult.TrueEgo || prev.TrueEgo,
                        Persona: aiResult.Persona || prev.Persona,
                        StateOfMind: aiResult.StateOfMind || prev.StateOfMind,
                        Boundaries: aiResult.Boundaries || prev.Boundaries,
                        Goal: aiResult.Goal || prev.Goal,
                        Beliefs: aiResult.Beliefs || prev.Beliefs,
                        Plan: isNewPlanTrash ? prev.Plan : safePlanStr,
                        HeightCm: aiResult.HeightCm || aiResult.heightCm || prev.HeightCm,
                        Age: aiResult.Age || aiResult.age || prev.Age,
                        Occupation: aiResult.Occupation || aiResult.occupation || prev.Occupation
                    };
                });
            }
        } 
    };

    const handleSave = () => {
        // Truyền cả OldName để App biết đường đối chiếu
        onSave({ OldName: npc.Name, ...formData });
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 md:p-4 z-[110]">
            <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col border border-sky-500/30">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xl font-bold text-sky-400">Chỉnh Sửa NPC</h3>
                    <button 
                        onClick={handleAiFill}
                        disabled={isGeneratingLore}
                        className="bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white font-bold py-2 px-4 rounded-xl text-sm shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                        title="AI sẽ viết lại toàn bộ thông tin dựa trên các từ khóa hiện có."
                    >
                        {isGeneratingLore ? (
                            <><div className="w-4 h-4 border-2 border-t-transparent border-white rounded-full animate-spin"></div>Đang viết...</>
                        ) : (
                            <>✨ AI Viết Chi Tiết (Lore)</>
                        )}
                    </button>
                </div>
                
                <div className="bg-sky-900/20 p-3 rounded-xl border border-sky-500/20 mb-4 text-[13px] text-sky-200/80 font-medium">
                    💡 <strong>Mẹo:</strong> Nhập vài từ khóa đơn giản (VD: "Thần lửa, tính nóng, thích mèo") rồi bấm nút <strong>AI Viết Chi Tiết</strong> ở trên để AI tự sáng tạo hồ sơ hoàn chỉnh.
                </div>

                <div className="space-y-4 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-sky-500/50 scrollbar-track-transparent flex-grow">
                    <div>
                        <label className="block text-sm font-bold text-cyan-400 mb-1.5 uppercase tracking-wide">Tên Nhân Vật (Danh tính):</label>
                        <input
                            type="text" name="Name" value={formData.Name} onChange={handleChange}
                            className="w-full p-3 bg-cyan-950/20 border border-cyan-500/50 rounded-xl text-cyan-100 font-bold focus:ring-cyan-400 focus:border-cyan-400 text-base leading-relaxed shadow-inner"
                            placeholder="Tên hiển thị của NPC..."
                        />
                        <p className="text-[11px] text-gray-500 mt-1.5 italic">Nếu đổi tên khác với lúc đầu, hệ thống sẽ báo cho AI biết nhân vật này đã bị lộ thân phận thật sự.</p>
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Mô tả (Description):</label>
                        <textarea
                            name="Description" value={formData.Description} onChange={handleChange}
                            className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-sky-500 focus:border-sky-500 text-sm leading-relaxed"
                            rows="3" placeholder="Mô tả ngoại hình, thân thế..."
                        />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                            <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Chiều cao (cm):</label>
                            <input type="number" name="HeightCm" value={formData.HeightCm} onChange={handleChange} placeholder="VD: 170" className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-sky-500 focus:border-sky-500 text-sm" />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Tuổi:</label>
                            <input type="number" name="Age" value={formData.Age} onChange={handleChange} placeholder="VD: 28" className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-sky-500 focus:border-sky-500 text-sm" />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Nghề nghiệp:</label>
                            <input type="text" name="Occupation" value={formData.Occupation} onChange={handleChange} placeholder="VD: Thầy giáo" className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-sky-500 focus:border-sky-500 text-sm" />
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-rose-900/10 p-3 rounded-xl border border-rose-500/20">
                            <label className="block text-sm font-bold text-rose-400 mb-1.5 uppercase tracking-wide">Bản Ngã (True Ego):</label>
                            <textarea 
                                name="TrueEgo" value={formData.TrueEgo} onChange={handleChange} 
                                className="w-full p-3 bg-[#0B0F19] border border-rose-500/30 rounded-xl text-white focus:ring-rose-500 focus:border-rose-500 text-sm leading-relaxed" 
                                rows="3" placeholder="Bản chất thật sự giấu kín bên trong..." 
                            />
                        </div>
                        <div className="bg-sky-900/10 p-3 rounded-xl border border-sky-500/20">
                            <label className="block text-sm font-bold text-sky-400 mb-1.5 uppercase tracking-wide">Vỏ Bọc (Persona):</label>
                            <textarea 
                                name="Persona" value={formData.Persona} onChange={handleChange} 
                                className="w-full p-3 bg-[#0B0F19] border border-sky-500/30 rounded-xl text-white focus:ring-sky-500 focus:border-sky-500 text-sm leading-relaxed" 
                                rows="3" placeholder="Chiếc mặt nạ đối nhân xử thế..." 
                            />
                        </div>
                    </div>

                    <div className="bg-amber-900/10 p-3 rounded-xl border border-amber-500/20">
                        <label className="block text-sm font-bold text-amber-400 mb-1.5 uppercase tracking-wide flex items-center gap-2"><span className="animate-pulse">⚡</span> Tình Trạng Tâm Lý (State of Mind):</label>
                        <textarea 
                            name="StateOfMind" value={formData.StateOfMind} onChange={handleChange} 
                            className="w-full p-3 bg-[#0B0F19] border border-amber-500/30 rounded-xl text-white focus:ring-amber-500 focus:border-amber-500 text-sm leading-relaxed" 
                            rows="2" placeholder="Suy nghĩ/Cảm xúc hiện tại về hoàn cảnh hoặc Main..." 
                        />
                    </div>
                        <div>
                            <label className="block text-sm font-bold text-red-400 mb-1.5 uppercase tracking-wide">Vùng Cấm (Boundaries):</label>
                            <textarea
                                name="Boundaries" value={formData.Boundaries} onChange={handleChange}
                                className="w-full p-3 bg-red-950/20 border border-red-500/30 rounded-xl text-red-200 focus:ring-red-500 focus:border-red-500 text-sm leading-relaxed placeholder-red-500/50"
                                rows="3" placeholder="Giới hạn đạo đức/tình dục tuyệt đối không vi phạm dù yêu đến mấy (VD: Không gọi chủ nhân)..."
                            />
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Mục tiêu (Goal):</label>
                        <textarea
                            name="Goal" value={formData.Goal} onChange={handleChange}
                            className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-sky-500 focus:border-sky-500 text-sm leading-relaxed"
                            rows="2" placeholder="Động lực thúc đẩy nhân vật..."
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Niềm tin (Beliefs):</label>
                        <textarea
                            name="Beliefs" value={formData.Beliefs} onChange={handleChange}
                            className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-sky-500 focus:border-sky-500 text-sm leading-relaxed"
                            rows="2" placeholder="Quan điểm sống, điều cấm kỵ..."
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Kế hoạch (Plan) - cách nhau bởi dấu ;</label>
                        <textarea
                            name="Plan" value={formData.Plan} onChange={handleChange}
                            className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-sky-500 focus:border-sky-500 text-sm leading-relaxed"
                            rows="2" placeholder="Duy trì luyện tập; Tìm kiếm Nobita..."
                        />
                    </div>
                </div>
                <div className="flex justify-end gap-3 mt-5 pt-5 border-t border-white/10">
                    <button onClick={onClose} className="py-2.5 px-5 bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-gray-200 font-bold rounded-xl shadow-md transition-colors text-sm">Hủy Bỏ</button>
                    <button onClick={handleSave} className="py-2.5 px-5 bg-sky-600/80 hover:bg-sky-500 text-white font-bold rounded-xl shadow-md transition-colors text-sm">Lưu Thay Đổi</button>
                </div>
            </div>
        </div>
    );
};

// --- (MỚI V18.6.0) COMPONENT SỬA NHÂN VẬT CHÍNH (ĐOẠT XÁ/CHUYỂN SINH) ---
const EditPlayerModal = ({ show, onClose, gameSettings, onSave }) => {
    const [formData, setFormData] = useState({ Name: '', Backstory: '', Personality: '', Goal: '', HeightCm: '', Age: '', Occupation: '' });

    useEffect(() => {
        if (show && gameSettings) {
            setFormData({
                Name: gameSettings.characterName || '',
                Backstory: gameSettings.characterBackstory || '',
                Personality: gameSettings.characterPersonality === 'Tùy chỉnh...' ? gameSettings.customCharacterPersonality : gameSettings.characterPersonality,
                Goal: gameSettings.characterGoal || '',
                HeightCm: gameSettings.characterHeightCm || '',
                Age: gameSettings.characterAge || '',
                Occupation: gameSettings.characterOccupation || ''
            });
        }
    }, [show, gameSettings]);

    if (!show) return null;

    const handleChange = (e) => { const { name, value } = e.target; setFormData(prev => ({ ...prev, [name]: value })); };

    const handleSave = () => { onSave(formData); };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 md:p-4 z-[120]">
            <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-2xl border border-indigo-500/30 flex flex-col max-h-[90vh]">
                <h3 className="text-xl font-bold text-indigo-400 mb-4">⚙️ Chỉnh Sửa Nhân Vật Chính</h3>
                <div className="bg-indigo-900/20 p-3 rounded-xl border border-indigo-500/20 mb-4 text-[13px] text-indigo-200/80 font-medium">
                    💡 <strong>Gợi ý:</strong> Rất hữu dụng khi nhân vật có biến cố lớn như Đoạt xá, Chuyển sinh, Cải trang ẩn danh hoặc Hợp thể đổi tên/tính cách mới.
                </div>
                <div className="space-y-4 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-indigo-500/50 scrollbar-track-transparent">
                    <div>
                        <label className="block text-sm font-bold text-indigo-400 mb-1.5 uppercase tracking-wide">Tên Nhân Vật:</label>
                        <input type="text" name="Name" value={formData.Name} onChange={handleChange} className="w-full p-3 bg-indigo-950/20 border border-indigo-500/50 rounded-xl text-indigo-100 focus:ring-indigo-400 focus:border-indigo-400 text-base font-bold shadow-inner" />
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Tiểu Sử / Ngoại Hình:</label>
                        <textarea name="Backstory" value={formData.Backstory} onChange={handleChange} className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-indigo-500 focus:border-indigo-500 text-sm leading-relaxed" rows="4" />
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Tính Cách / Bản Ngã:</label>
                        <textarea name="Personality" value={formData.Personality} onChange={handleChange} className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-indigo-500 focus:border-indigo-500 text-sm leading-relaxed" rows="2" />
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Mục Tiêu Cốt Lõi:</label>
                        <textarea name="Goal" value={formData.Goal} onChange={handleChange} className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-indigo-500 focus:border-indigo-500 text-sm leading-relaxed" rows="2" />
                    </div>
                    {/* --- (v23) 3 trường mới --- */}
                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">🎂 Tuổi:</label>
                            <input type="text" name="Age" value={formData.Age} onChange={handleChange} placeholder="VD: 22" className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-indigo-500 focus:border-indigo-500 text-sm" />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">🧍 Cao (cm):</label>
                            <input type="text" name="HeightCm" value={formData.HeightCm} onChange={handleChange} placeholder="VD: 175" className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-indigo-500 focus:border-indigo-500 text-sm" />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">💼 Nghề nghiệp:</label>
                            <input type="text" name="Occupation" value={formData.Occupation} onChange={handleChange} placeholder="VD: Sinh viên" className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-indigo-500 focus:border-indigo-500 text-sm" />
                        </div>
                    </div>
                </div>
                <div className="flex justify-end gap-3 mt-5 pt-5 border-t border-white/10">
                    <button onClick={onClose} className="py-2.5 px-5 bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-gray-200 font-bold rounded-xl shadow-md transition-colors text-sm">Hủy Bỏ</button>
                    <button onClick={handleSave} className="py-2.5 px-5 bg-indigo-600/80 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-md transition-colors text-sm">Lưu Thay Đổi</button>
                </div>
            </div>
        </div>
    );
};

// --- (MỚI GIAI ĐOẠN 2) COMPONENT EDIT LORE CHUNG ---
const EditGenericLoreModal = ({ show, onClose, item, category, onSave, onAiGenerate, isGenerating }) => {
    const [formData, setFormData] = useState({});

    useEffect(() => {
        if (item) {
            // Khởi tạo state. Chuyển mảng Tags thành chuỗi để dễ gõ
            setFormData({
                ...item,
                Tags: (item.Tags && Array.isArray(item.Tags)) ? item.Tags.join(', ') : (item.Tags || '')
            });
        }
    }, [item]);

    if (!show || !item) return null;

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        const finalValue = type === 'checkbox' ? checked : (type === 'number' ? Number(value) : value);
        setFormData(prev => ({ ...prev, [name]: finalValue }));
    };

    const handleSave = () => {
        const finalData = { ...formData };
        // Chuyển Tags ngược lại thành mảng trước khi lưu nếu là Kỹ Năng
        if (category === 'playerSkills' && typeof finalData.Tags === 'string') {
            finalData.Tags = finalData.Tags.split(',').map(t => t.trim()).filter(t => t);
        }
        // Chuẩn hóa tên cho Trạng Thái vì dữ liệu hiển thị đọc biến chữ thường
        if (category === 'playerStatus') {
             finalData.name = finalData.Name || finalData.name;
             finalData.description = finalData.Description || finalData.description;
        }
        onSave(finalData);
    };

    const getCategoryTitle = () => {
        switch(category) {
            case 'playerSkills': return 'Kỹ Năng';
            case 'inventory': return 'Vật Phẩm Balo';
            case 'locations': return 'Địa Điểm';
            case 'items': return 'Lore Thế Giới';
            case 'titles': return 'Danh Hiệu'; // (MỚI 2.1) Tiêu đề cho modal sửa
            case 'playerStatus': return 'Trạng Thái';
            case 'npcStatus': return 'Trạng Thái NPC';
            case 'npcSkills': return 'Kỹ Năng NPC';
            default: return 'Thông Tin';
        }
    };

    const isNew = !item.Name && !item.name;
    const modalTitle = isNew ? `Thêm Mới ${getCategoryTitle()}` : `Sửa ${getCategoryTitle()}: ${item.Name || item.name}`;

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 md:p-4 z-[115]">
            <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-indigo-500/30">
                <div className="flex justify-between items-center mb-4 gap-2">
                    <h3 className="text-xl font-bold text-indigo-400 truncate">{modalTitle}</h3>
                    <button 
                        onClick={() => onAiGenerate(formData)}
                        disabled={isGenerating}
                        className="flex-shrink-0 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-bold py-2 px-3 rounded-xl text-sm shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                    >
                        {isGenerating ? <div className="w-4 h-4 border-2 border-t-transparent border-white rounded-full animate-spin"></div> : '✨'}
                        <span className="hidden sm:inline">AI Viết Lại</span>
                    </button>
                </div>
                
                <div className="space-y-4 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-indigo-500/50 scrollbar-track-transparent flex-grow">
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Tên (Name):</label>
                        <input
                            type="text" name="Name" value={formData.Name || formData.name || ''} onChange={handleChange}
                            className="w-full p-2.5 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Mô tả chi tiết:</label>
                        <textarea
                            name="description" value={formData.description || formData.Description || ''} onChange={handleChange}
                            className="w-full p-3 bg-[#161B29] border border-[#2E3C56] rounded-xl text-white focus:ring-indigo-500 focus:border-indigo-500 text-sm leading-relaxed"
                            rows="5"
                        />
                    </div>

                    {/* --- (MỚI 2.1) CÁC TRƯỜNG DÀNH RIÊNG CHO DANH HIỆU --- */}
                    {category === 'titles' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-indigo-900/10 p-3 rounded-xl border border-indigo-500/20">
                            <div>
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Khu vực (Scope):</label>
                                <input type="text" name="Scope" value={formData.Scope || formData.Region || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" placeholder="VD: Trường Teitan, Tokyo..." />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Phe phái (Faction):</label>
                                <input type="text" name="Faction" value={formData.Faction || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" placeholder="VD: Học sinh, Cảnh sát..." />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Sắc thái (Tone):</label>
                                <input type="text" name="Tone" value={formData.Tone || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" placeholder="VD: Ngưỡng mộ, Khiếp sợ..." />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Tác dụng (Effect):</label>
                                <textarea name="Effect" value={formData.Effect || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" rows="2" placeholder="Tác động lên NPC..." />
                            </div>
                        </div>
                    )}

                    
                    {/* --- CÁC TRƯỜNG DÀNH RIÊNG CHO KỸ NĂNG --- */}
                    {(category === 'playerSkills' || category === 'npcSkills') && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-indigo-900/10 p-3 rounded-xl border border-indigo-500/20">
                            <div>
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Cấp độ (Level):</label>
                                <input type="text" name="level" value={formData.level || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Phân Loại (Type):</label>
                                <input type="text" name="Type" value={formData.Type || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Bậc (Tier):</label>
                                <input type="text" name="Tier" value={formData.Tier || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Thẻ (Tags - cách nhau bằng phẩy):</label>
                                <input type="text" name="Tags" value={formData.Tags || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" />
                            </div>
                        </div>
                    )}

                    {/* --- CÁC TRƯỜNG DÀNH RIÊNG CHO TRẠNG THÁI --- */}
                    {(category === 'playerStatus' || category === 'npcStatus') && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-blue-900/10 p-3 rounded-xl border border-blue-500/20">
                            <div>
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Phân Loại (Type):</label>
                                <select name="type" value={formData.type || 'neutral'} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm">
                                    <option value="neutral">Bình thường (Neutral)</option>
                                    <option value="buff">Có lợi (Buff)</option>
                                    <option value="debuff">Bất lợi (Debuff)</option>
                                    <option value="injury">Chấn thương (Injury)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Thời gian (Duration):</label>
                                <input type="text" name="duration" value={formData.duration || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" placeholder="VD: 3 day, 12 hour, vô hạn..." />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Nguồn gốc (Source):</label>
                                <input type="text" name="source" value={formData.source || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" placeholder="VD: Hệ thống, Kẻ thù..." />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Ảnh hưởng cụ thể (Effects):</label>
                                <textarea name="effects" value={formData.effects || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" rows="2" placeholder="Mô tả tác dụng của trạng thái này..." />
                            </div>
                        </div>
                    )}

                    {/* --- CÁC TRƯỜNG DÀNH RIÊNG CHO BALO --- */}
                    {category === 'inventory' && (
                        <div className="bg-orange-900/10 p-3 rounded-xl border border-orange-500/20 space-y-3">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Loại:</label>
                                    <input type="text" name="Type" value={formData.Type || ''} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-400 mb-1 uppercase">Số lượng / Lần dùng:</label>
                                    <input type="number" name="Uses" value={formData.Uses || 0} onChange={handleChange} className="w-full p-2 bg-[#161B29] border border-[#2E3C56] rounded-lg text-white text-sm" />
                                </div>
                            </div>
                            <div className="flex gap-4 pt-2">
                                <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                                    <input type="checkbox" name="Equippable" checked={!!formData.Equippable} onChange={handleChange} className="rounded text-indigo-500 bg-gray-700 border-gray-600" /> Có thể trang bị
                                </label>
                                <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                                    <input type="checkbox" name="Consumable" checked={!!formData.Consumable} onChange={handleChange} className="rounded text-indigo-500 bg-gray-700 border-gray-600" /> Vật phẩm tiêu hao
                                </label>
                            </div>
                        </div>
                    )}
                </div>
                <div className="flex justify-end gap-3 mt-5 pt-5 border-t border-white/10">
                    <button onClick={onClose} className="py-2.5 px-5 bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-gray-200 font-bold rounded-xl shadow-md transition-colors text-sm">Hủy</button>
                    <button onClick={handleSave} className="py-2.5 px-5 bg-indigo-600/80 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-md transition-colors text-sm">Lưu Dữ Liệu</button>
                </div>
            </div>
        </div>
    );
};

// --- (MỚI FIX CHÍ MẠNG) ĐỘNG CƠ CHỐNG TREO MẠNG (TIMEOUT FETCH) ---
const fetchWithTimeout = async (url, options, timeout = 20000) => {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);
    try {
        const response = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(id);
        return response;
    } catch (error) {
        clearTimeout(id);
        if (error.name === 'AbortError') {
            throw new Error('Đường truyền AI quá tải hoặc không phản hồi. Vui lòng thử lại.');
        }
        throw error;
    }
};

// --- (MỚI v25) CƠ CHẾ RETRY CHUẨN HÓA: gặp lỗi -> đợi 1 giây -> thử lại 1 lần ---
// Áp dụng cho MỌI cuộc gọi API đơn giản (không cần xoay vòng key phức tạp)
// Trả về Response nếu thành công, ném lỗi nếu cả 2 lần đều thất bại
const fetchWithRetry401 = async (url, options, timeout = 30000) => {
    let response;
    try {
        response = await fetchWithTimeout(url, options, timeout);
    } catch (err) {
        // Lỗi mạng lần 1 -> thử lại sau 1s
        console.warn('[fetchWithRetry401] Lỗi mạng lần 1, thử lại sau 1s...', err.message);
        await new Promise(resolve => setTimeout(resolve, 1000));
        response = await fetchWithTimeout(url, options, timeout);
    }

    // Lần 1 trả về lỗi HTTP (401, 429, 5xx) -> đợi 1s -> thử lại
    if (!response.ok) {
        const statusCode = response.status;
        console.warn(`[fetchWithRetry401] Lần 1 lỗi HTTP ${statusCode}, đợi 1s rồi thử lại...`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        try {
            response = await fetchWithTimeout(url, options, timeout);
        } catch (err2) {
            console.error('[fetchWithRetry401] Lần 2 cũng lỗi mạng:', err2.message);
            throw err2;
        }
        // Lần 2 vẫn lỗi -> báo lỗi thật sự
        if (!response.ok) {
            console.error(`[fetchWithRetry401] Lần 2 vẫn lỗi HTTP ${response.status}. Báo lỗi.`);
        }
    }

    return response;
};
// --- (MỚI V18.2.0) TRUNG TÂM CÀI ĐẶT GIAO DIỆN ---
const AppearanceModal = ({ show, onClose, appearance, setAppearance }) => {
    if (!show) return null;

    const fonts = [
        { id: "'Arial', sans-serif", name: "Arial", desc: "Mặc định, dễ nhìn" },
        { id: "'Times New Roman', serif", name: "Times New Roman", desc: "Chuẩn tiểu thuyết" },
        { id: "'Roboto', sans-serif", name: "Roboto", desc: "Hiện đại, gọn gàng" },
        { id: "'Courier New', monospace", name: "Courier", desc: "Kiểu máy đánh chữ" }
    ];

    const themes = [
        { id: 'dark', name: "Tối (Dark)", icon: "🌙", bg: "bg-[#0B0F19] text-gray-200" },
        { id: 'light', name: "Sáng (Light)", icon: "☀️", bg: "bg-gray-100 text-gray-800" },
        { id: 'sepia', name: "Giấy Cổ (Sepia)", icon: "📜", bg: "bg-[#F4ECD8] text-[#433422]" },
        { id: 'oled', name: "Đen tuyền (OLED)", icon: "🌑", bg: "bg-black text-gray-300 border border-gray-700" }
    ];

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[150]">
            <div className="bg-[#0B0F19] p-6 rounded-2xl shadow-2xl w-full max-w-sm border border-pink-500/30">
                <h3 className="text-xl font-bold text-pink-400 mb-6 flex items-center gap-2"><span className="text-2xl">🎨</span> Giao Diện Hiển Thị</h3>
                
                {/* Chỉnh Cỡ Chữ */}
                <div className="mb-6">
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Cỡ Chữ (Font Size)</label>
                    <div className="flex items-center gap-4 bg-[#161B29] p-2 rounded-xl border border-[#2E3C56]">
                        <button onClick={() => setAppearance(p => ({...p, fontSize: Math.max(12, p.fontSize - 1)}))} className="w-10 h-10 rounded-lg bg-gray-800 hover:bg-gray-700 text-white font-bold flex items-center justify-center transition-colors">A-</button>
                        <div className="flex-grow text-center text-xl font-black text-pink-300">{appearance.fontSize}</div>
                        <button onClick={() => setAppearance(p => ({...p, fontSize: Math.min(32, p.fontSize + 1)}))} className="w-10 h-10 rounded-lg bg-gray-800 hover:bg-gray-700 text-white font-bold flex items-center justify-center transition-colors">A+</button>
                    </div>
                </div>

                {/* Chỉnh Font Chữ */}
                <div className="mb-6">
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Phông Chữ (Font Family)</label>
                    <div className="grid grid-cols-2 gap-2">
                        {fonts.map(font => (
                            <button 
                                key={font.id} 
                                onClick={() => setAppearance(p => ({...p, font: font.id}))}
                                className={`p-2 rounded-xl text-left border transition-all ${appearance.font === font.id ? 'bg-pink-900/40 border-pink-500 text-pink-200' : 'bg-[#161B29] border-[#2E3C56] text-gray-400 hover:border-pink-500/50'}`}
                                style={{ fontFamily: font.id }}
                            >
                                <div className="font-bold text-sm">{font.name}</div>
                                <div className="text-[9px] opacity-70 mt-0.5">{font.desc}</div>
                            </button>
                        ))}
                    </div>
                </div>

                {/* Chỉnh Nền */}
                <div className="mb-6">
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Giao Diện (Theme)</label>
                    <div className="grid grid-cols-2 gap-2">
                        {themes.map(theme => (
                            <button 
                                key={theme.id} 
                                onClick={() => setAppearance(p => ({...p, theme: theme.id}))}
                                className={`flex items-center gap-2 p-3 rounded-xl border transition-all ${theme.bg} ${appearance.theme === theme.id ? 'ring-2 ring-pink-500 shadow-[0_0_15px_rgba(236,72,153,0.4)] scale-[1.02]' : 'opacity-70 hover:opacity-100'}`}
                            >
                                <span className="text-xl">{theme.icon}</span>
                                <span className="font-bold text-sm tracking-wide">{theme.name}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <button onClick={onClose} className="w-full bg-[#1A233A] hover:bg-[#232F4C] border border-white/5 text-white font-bold py-3.5 rounded-xl shadow-md transition-colors uppercase tracking-widest text-sm mt-2">
                    Lưu & Đóng
                </button>
            </div>
        </div>
    );
};
// --------------------------------------------------

// --- Main App Component ---
const App = () => {
  const [currentScreen, setCurrentScreen] = useState('initial');
  const [gameSettings, setGameSettings] = useState({ 
    theme: '', setting: '', 
    characterName: '', characterPersonality: PLAYER_PERSONALITIES[0], customCharacterPersonality: '', 
    characterGender: 'Không xác định', characterBackstory: '', preferredInitialSkill: '', 
    difficulty: 'Thường', difficultyDescription: '',
    initialWorldElements: [], useCharacterGoal: false, characterGoal: '', allowCustomActionInput: true,
    coreRules: [],
    // (MỚI) Thêm state cho Đồng nhân
    isFanfiction: false,
    fanfictionIP: '',
    narratorStyle: 'Mặc định (Tùy AI)',
    skillMasteryLevels: MASTERY_LEVELS_MAP['Mặc định (Tùy AI)'],
    isReactionMode: false,
    // (FIX v26) Thông tin bổ sung nhân vật chính
    characterAge: '',
    characterHeightCm: '',
    characterOccupation: ''
  });
  const [storyHistory, setStoryHistory] = useState([]); 
  const [currentStory, setCurrentStory] = useState('');
  const [streamingText, setStreamingText] = useState(''); // (v32) Text đang stream từ AI 2
  const [choices, setChoices] = useState([]);
  const [isLoading, setIsLoading] = useState(false); 
  const [apiPhase, setApiPhase] = useState(0); // (MỚI) Theo dõi tiến độ 2 API: 0, 1, 2
  const [isSaving, setIsSaving] = useState(false);
  const [userId, setUserId] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [chatHistoryForGemini, setChatHistoryForGemini] = useState([]);
  const [currentGameId, setCurrentGameId] = useState(null);
  const [savedGames, setSavedGames] = useState([]);
  const [showLoadGameModal, setShowLoadGameModal] = useState(false);
  const [modalMessage, setModalMessage] = useState({ show: false, title: '', content: '', type: 'info' });
  const [confirmationModal, setConfirmationModal] = useState({ show: false, title: '', content: '', onConfirm: null, onCancel: null, confirmText: 'Xác nhận', cancelText: 'Hủy'});
  const [customActionInput, setCustomActionInput] = useState('');
  
  // --- (MỚI V18.2.0) BỘ QUẢN LÝ GIAO DIỆN TỔNG HỢP ---
  const [appearance, setAppearance] = useState(() => {
      const saved = localStorage.getItem('simulator_appearance');
      // Tự động Migrate từ biến lightMode cũ sang chuẩn mới
      const oldLightMode = localStorage.getItem('simulator_lightMode');
      let defaultTheme = 'dark';
      if (oldLightMode && JSON.parse(oldLightMode) === true) defaultTheme = 'light';
      return saved ? JSON.parse(saved) : { theme: defaultTheme, font: "'Arial', sans-serif", fontSize: 16 };
  });
  useEffect(() => { localStorage.setItem('simulator_appearance', JSON.stringify(appearance)); }, [appearance]);
  const [showAppearanceModal, setShowAppearanceModal] = useState(false);

  const selectedModel = GEMINI_MODEL_ID;

  // (THAY ĐỔI V9.0.0) Sử dụng useReducer thay vì useState
  const [knowledgeBase, dispatchKnowledge] = useReducer(knowledgeReducer, initialKnowledgeBase);

  const [showCharacterInfoModal, setShowCharacterInfoModal] = useState(false);
  const [isFetchingSuggestions, setIsFetchingSuggestions] = useState(false);
  const [showSuggestionsModal, setShowSuggestionsModal] = useState({ show: false, fieldType: null, suggestions: [], isLoading: true, title: '' });
  const [isGeneratingContent, setIsGeneratingContent] = useState(false); 
  const [isGeneratingDifficultyDesc, setIsGeneratingDifficultyDesc] = useState(false);
  const [isGeneratingInitialElementDesc, setIsGeneratingInitialElementDesc] = useState({});
  const [isGeneratingGoal, setIsGeneratingGoal] = useState(false); 
  const [isGeneratingSuggestedActions, setIsGeneratingSuggestedActions] = useState(false);
  const [isAuditing, setIsAuditing] = useState(false); // (MỚI) State cho nút Quét Lỗi Thẻ
  const [suggestedActionsList, setSuggestedActionsList] = useState([]);
  const [showSuggestedActionsModal, setShowSuggestedActionsModal] = useState(false);
  const [isGeneratingCharacterName, setIsGeneratingCharacterName] = useState(false);
  const [isGeneratingInitialSkill, setIsGeneratingInitialSkill] = useState(false);
  const [showQuickLoreModal, setShowQuickLoreModal] = useState(false);
  const [isAutoGeneratingSetup, setIsAutoGeneratingSetup] = useState(false);
  const [quickLoreContent, setQuickLoreContent] = useState(null);
  const [memories, setMemories] = useState([]);
  const [showMemoryModal, setShowMemoryModal] = useState(false);
  const [showWorldKnowledgeModal, setShowWorldKnowledgeModal] = useState(false);
  const [longTermMemories, setLongTermMemories] = useState([]);
  const [coreMemories, setCoreMemories] = useState([]);
  const [showEditXungHoModal, setShowEditXungHoModal] = useState(false);
  const [editingNpc, setEditingNpc] = useState(null);
  const [showEditNpcModal, setShowEditNpcModal] = useState(false);
  // (MỚI) State cho loading AI generate lore
  const [isGeneratingLore, setIsGeneratingLore] = useState(false);
  // (MỚI) State cho loading tóm tắt ký ức
  const [isSummarizingMemories, setIsSummarizingMemories] = useState(false);
  // (MỚI V18.8.0) State cho loading tóm tắt thế giới
  const [isSummarizingWorld, setIsSummarizingWorld] = useState(false);
  // (MỚI) State cho AI kí ức cốt lõi
  const [isGeneratingCoreMemory, setIsGeneratingCoreMemory] = useState(false);
  // (MỚI) State cho AI tóm tắt NVC
  const [isGeneratingPlayerFill, setIsGeneratingPlayerFill] = useState(false);

  // --- TIMELINE AI SUMMARIES (Lifted lên App để persist Firestore + JSON export) ---
  const [timelineAiSummaries, setTimelineAiSummaries] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(TIMELINE_CACHE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  });
  // Đồng bộ localStorage mỗi khi thay đổi
  useEffect(() => {
    try {
      localStorage.setItem(TIMELINE_CACHE_KEY, JSON.stringify(timelineAiSummaries));
    } catch(e) { console.warn('Timeline cache write failed:', e); }
  }, [timelineAiSummaries]);

    // --- (MỚI) STATE QUẢN LÝ RADAR QUÉT LỖI ---
  const [showAuditModal, setShowAuditModal] = useState(false);


  // --- (MỚI GIAI ĐOẠN 2) STATE & HÀM CHO EDIT LORE CHUNG ---
  const [showEditGenericLoreModal, setShowEditGenericLoreModal] = useState(false);
  const [editingGenericLore, setEditingGenericLore] = useState(null);
  const [editGenericLoreCategory, setEditGenericLoreCategory] = useState('');
  const [isGeneratingGenericLore, setIsGeneratingGenericLore] = useState(false);

  const [showEditPlayerModal, setShowEditPlayerModal] = useState(false);

  // (FIX CHÍ MẠNG) Phục hồi lại ổ khóa cơ học bị mất khi quay về bản cũ
  const isProcessingRef = useRef(false);
  // Guard chống race condition: mỗi lượt có 1 turnId riêng.
  // setTimeout audit chỉ chạy nếu turnId khớp với lượt hiện tại khi timeout kích hoạt.
  const latestTurnIdRef = useRef(null);
  // Guard chống audit bị gọi đôi trong cùng 1 lượt (background audit chạy 2 lần)
  const lastAuditedTurnIdRef = useRef(null);
  // (MỚI v19.1.0 - AI 0) Lưu bản đồ thế giới do AI 0 tạo ra — dùng Ref để không gây re-render
  const worldDirectorContextRef = useRef("");

  // ============================================================
  // (v40.0 - GEMINI CONTEXT CACHE - ĐẠI NÂNG CẤP)
  // Cache chứa TOÀN BỘ system prompts tĩnh bất biến:
  //   SYSTEM_RULES + SYSTEM_PROMPT_WRITER + SYSTEM_PROMPT_1A +
  //   SYSTEM_PROMPT_AUDITOR + SYSTEM_PROMPT_RADAR
  // → Mỗi lượt chơi KHÔNG cần gửi lại ~8KB system text này.
  // Lưu: { name, expireTime, apiKey, model }
  // ============================================================

  // Nội dung tĩnh gộp lại — đây là thứ được cache lên server Gemini
  const STATIC_CACHE_CONTENT = [
    SYSTEM_RULES,
    "\n\n=== AI HỌA SĨ BỐI CẢNH (1A) ===\n" + SYSTEM_PROMPT_1A,
    "\n\n=== AI NHÀ VĂN (WRITER) ===\n" + SYSTEM_PROMPT_WRITER,
    "\n\n=== AI KIỂM TOÁN (AUDITOR) ===\n" + SYSTEM_PROMPT_AUDITOR,
    "\n\n=== AI KIỂM TOÁN NỀN (RADAR) ===\n" + SYSTEM_PROMPT_RADAR,
  ].join('');

  const geminiCacheRef = useRef(null); // Cache đang active trong session

  // Tạo mới hoặc dùng lại cache toàn bộ system prompts tĩnh
  const ensureGeminiCache = useCallback(async (apiKey, model) => {
    // Chuẩn hóa model về dạng base — chỉ 2.5-flash / 2.5-pro hỗ trợ Context Caching
    const CACHEABLE_MODEL = model.includes(GEMINI_MODEL_ID) ? GEMINI_MODEL_ID
                          : model.includes('gemini-2.5-flash') ? 'gemini-2.5-flash'
                          : model.includes('gemini-2.5-pro')   ? 'gemini-2.5-pro'
                          : null; // model khác không hỗ trợ cache
    if (!CACHEABLE_MODEL) return null;

    const effectiveKey = "";

    // 1. Kiểm tra cache hiện tại: còn hạn + đúng key + đúng model
    const existing = geminiCacheRef.current;
    if (existing && existing.apiKey === effectiveKey && existing.model === CACHEABLE_MODEL) {
      const remainMs = new Date(existing.expireTime).getTime() - Date.now();
      if (remainMs > 5 * 60 * 1000) {
        console.log(`✅ [Cache] Dùng lại cache: ${existing.name} (còn ${Math.floor(remainMs/60000)} phút)`);
        return existing.name;
      }
      console.log(`⏳ [Cache] Cache sắp hết hạn, tạo mới...`);
    }

    // 2. Tạo cache mới — gộp TOÀN BỘ system prompts tĩnh vào systemInstruction
    try {
      const createUrl = `https://generativelanguage.googleapis.com/v1beta/cachedContents?key=${effectiveKey}`;
      const body = {
        model: `models/${CACHEABLE_MODEL}`,
        systemInstruction: { parts: [{ text: STATIC_CACHE_CONTENT }] },
        contents: [],
        ttl: "3600s"  // 1 giờ
      };
      const res = await fetch(createUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.warn(`⚠️ [Cache] Tạo cache thất bại (${res.status}): ${errText}. Dùng prompt thường.`);
        return null;
      }
      const data = await res.json();
      const cacheEntry = {
        name: data.name,
        expireTime: data.expireTime,
        apiKey: effectiveKey,
        model: CACHEABLE_MODEL
      };
      geminiCacheRef.current = cacheEntry;
      console.log(`🆕 [Cache] Đã cache toàn bộ system prompts: ${data.name} (hết hạn ${new Date(data.expireTime).toLocaleTimeString()})`);
      return data.name;
    } catch (err) {
      console.warn(`⚠️ [Cache] Lỗi khi tạo cache: ${err.message}. Dùng prompt thường.`);
      return null;
    }
  }, []);

  // Gia hạn cache thêm 1 giờ — gọi khi còn < 20 phút (tăng từ 15 để an toàn hơn)
  const renewGeminiCache = useCallback(async (cacheName, apiKey) => {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/${cacheName}?key=${apiKey || ""}`;
      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: "3600s" })
      });
      if (res.ok) {
        const data = await res.json();
        if (geminiCacheRef.current) {
          geminiCacheRef.current.expireTime = data.expireTime;
          console.log(`🔄 [Cache] Đã gia hạn: ${cacheName} đến ${new Date(data.expireTime).toLocaleTimeString()}`);
        }
      }
    } catch (err) {
      console.warn(`⚠️ [Cache] Lỗi gia hạn cache: ${err.message}`);
    }
  }, []);

  // Xóa cache khi bắt đầu game mới / đổi key / cần invalidate
  const invalidateGeminiCache = useCallback(async () => {
    const existing = geminiCacheRef.current;
    if (!existing) return;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/${existing.name}?key=${existing.apiKey}`;
      await fetch(url, { method: 'DELETE' });
      console.log(`🗑️ [Cache] Đã xóa cache: ${existing.name}`);
    } catch (err) {
      console.warn(`⚠️ [Cache] Lỗi xóa cache: ${err.message}`);
    }
    geminiCacheRef.current = null;
  }, []);
  // ============================================================
  // (KẾT THÚC GEMINI CACHE v40.0)
  // ============================================================

  // --- (MỚI GIAI ĐOẠN 1.2) HÀM QUẢN LÝ TỪ ĐIỂN BÁCH KHOA ---
  const addEncyclopediaEntry = () => dispatchKnowledge({ type: 'ADD_ENCYCLOPEDIA_ENTRY' });
  const updateEncyclopediaEntry = (id, updates) => dispatchKnowledge({ type: 'UPDATE_ENCYCLOPEDIA_ENTRY', payload: { id, updates } });
  const deleteEncyclopediaEntry = (id) => dispatchKnowledge({ type: 'DELETE_ENCYCLOPEDIA_ENTRY', payload: { id } });

  const handleSaveEncyclopediaToFile = () => {
    const data = knowledgeBase.encyclopedia || [];
    if (data.length === 0) {
        setModalMessage({ show: true, title: 'Trống', content: 'Từ điển đang trống, không có gì để lưu.', type: 'info' });
        return;
    }
    const jsonString = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `encyclopedia_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setModalMessage({ show: true, title: 'Đã Lưu', content: `Từ điển đã được xuất ra tệp thành công.`, type: 'success' });
  };

  const handleLoadEncyclopediaFromFile = (event) => {
    const fileInput = event.target;
    const file = fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const text = e.target.result;
            const data = JSON.parse(text);
            if (Array.isArray(data)) {
                // Thêm id (chuẩn UUID) cho các mục nếu file tải lên không có
                const processedData = data.map(item => ({ ...item, id: item.id || crypto.randomUUID() }));
                dispatchKnowledge({ type: 'SET_ENCYCLOPEDIA_FROM_FILE', payload: processedData });
                setModalMessage({ show: true, title: 'Thành Công', content: `Đã nạp ${processedData.length} mục vào Từ điển.`, type: 'success' });
            } else {
                throw new Error("Tệp không đúng định dạng mảng JSON [ {keys: '', content: ''} ].");
            }
        } catch (error) {
            console.error("Error loading encyclopedia:", error);
            setModalMessage({ show: true, title: 'Lỗi', content: `Tải từ điển thất bại: ${error.message}`, type: 'error' });
        } finally {
            fileInput.value = null; // Reset input để tải lại cùng 1 file không bị lỗi
        }
    };
    reader.readAsText(file);
  };
  // --------------------------------------------------------

  const handleGenerateGenericLore = async (inputData, category, currentStoryHistory, currentMemories) => {
      setIsGeneratingGenericLore(true);
      const { Name, Description, name, description, level } = inputData;
      
      // (FIX TỐI THƯỢNG) Ép AI nhận diện vũ khí, kỹ năng nguyên tác VÀ LUẬT CỐT LÕI
      const { theme, setting, isFanfiction, fanfictionIP, coreRules } = gameSettings;
      
      // Bơm Ký Ức: Xé tường phòng tối cho AI thấy lịch sử truyện
      const recentStory = (currentStoryHistory || []).filter(i => i.type === 'story').slice(-3).map(i => i.content).join('\n\n');
      const unpinnedMemories = (currentMemories || []).filter(m => !m.pinned).map(m => `- ${m.content}`).join('\n');
      const storyContextInjection = `
      **DIỄN BIẾN MỚI NHẤT (BẮT BUỘC ĐỌC ĐỂ TÓM TẮT CHO ĐÚNG):**
      --- Mạch truyện đang diễn ra:
      ${recentStory || "Chưa có cốt truyện."}
      --- Ký ức ngắn hạn hệ thống ghi nhận:
      ${unpinnedMemories || "Chưa có ký ức."}
      `;

      // (FIX) Trích xuất Luật Cốt Lõi để bơm vào Prompt
      const coreRulesStr = coreRules && coreRules.length > 0 ? coreRules.map(r => `- ${r.content}`).join('\n') : 'Không có.';

      let categoryName = "Vật phẩm/Thực thể";
      let instructionDesc = "Mô tả (Description) BẮT BUỘC phải cực kỳ súc tích, đi thẳng vào đặc điểm cốt lõi. Tối đa 2-3 câu.";
      let extraInstructions = "";
      let exampleOutput = `{\n  "Name": "Vật Phẩm Lạ",\n  "Description": "Một món đồ không rõ lai lịch."\n}`;

      if (category === 'playerSkills') {
          categoryName = "Kỹ năng/Pháp thuật";
          instructionDesc = "Mô tả PHẢI đi thẳng vào CÔNG DỤNG THỰC TẾ và UY LỰC của chiêu thức. Cấm viết văn tự sự lê thê.";
          extraInstructions = `\n4. **Trường dữ liệu bắt buộc:** \`Tier\` (Bậc: Cơ Bản/Sơ Cấp/Trung Cấp/Cao Cấp/Đỉnh Cấp/Siêu Cấp), \`Type\` (Loại) và \`Level\` (Độ Thuần Thục). \n🔴 ĐẶC BIỆT CHÚ Ý VỀ LEVEL VÀ TIER:\n- Chuỗi Thuần Thục cho phép: [${gameSettings.skillMasteryLevels}].\n- Hiện tại Level là "${level || 'Chưa rõ'}". NẾU kỹ năng đang phát triển, CHỈ ĐƯỢC CHỌN 1 NẤC TIẾP THEO TRONG CHUỖI TRÊN để cập nhật Level. TUYỆT ĐỐI CẤM dùng các từ ngoài chuỗi (như Sơ Học, Tiểu Thành nếu chúng không có mặt trong chuỗi)!\n- TUYỆT ĐỐI CẤM tự ý tăng Bậc (Tier) nếu Level chưa đạt mức tối đa của chuỗi!`;
          exampleOutput = `{\n  "Name": "Lao Động Chân Tay",\n  "Tier": "Cơ Bản",\n  "Level": "(Chọn 1 nấc trong chuỗi thuần thục)",\n  "Type": "Sinh Tồn",\n  "Description": "Kỹ năng làm việc nặng nhọc, gia tăng sức chịu đựng."\n}`;
      } else if (category === 'inventory') {

          categoryName = "Vật phẩm trong balo";
          instructionDesc = "Mô tả công dụng thực tế của vật phẩm khi sử dụng hoặc trang bị. Ngắn gọn, rõ ràng.";
          exampleOutput = `{\n  "Name": "Kim Sang Dược",\n  "Description": "Bột thuốc trị thương hảo hạng, cầm máu tức thì và làm liền sẹo nhanh chóng."\n}`;
      } else if (category === 'locations') {
          categoryName = "Địa điểm (Khung Cảnh)";
          instructionDesc = "Mô tả CẢNH QUAN, BẦU KHÔNG KHÍ (Atmosphere) và SỰ THAY ĐỔI VẬT LÝ (VD: bị phá hủy, tàn tích). Cấm miêu tả công dụng.";
          exampleOutput = `{\n  "Name": "Bờ Sông Hoang Vắng",\n  "Description": "Một đoạn sông tĩnh lặng, nước chảy xiết. Xung quanh lau sậy mọc um tùm, thỉnh thoảng có tiếng quạ kêu lạnh lẽo."\n}`;
      } else if (category === 'items') {
          categoryName = "Vật phẩm Thế giới / Truyền thuyết (Lore)";
          instructionDesc = "Mô tả NGUỒN GỐC, LỊCH SỬ hoặc HÀO QUANG BÍ ẨN của sự vật này trong thế giới.";
          exampleOutput = `{\n  "Name": "Ngọc Bội Cổ Xưa",\n  "Description": "Miếng ngọc sứt mẻ mang theo một luồng khí tức xa xưa, dường như ẩn chứa bí mật về một gia tộc đã diệt vong."\n}`;
      } else if (category === 'playerStatus' || category === 'npcStatus') {
          categoryName = "Trạng Thái (Buff/Debuff/Chấn thương)";
          instructionDesc = "Mô tả ngắn gọn nguyên nhân gây ra trạng thái này (Cảm giác cơ thể/tinh thần).";
          extraInstructions = "\n4. **Trường dữ liệu bắt buộc:** Phải tạo thêm trường `effects` (Tác dụng cụ thể) và `type` (Phân loại: 'buff', 'debuff', hoặc 'injury').";
          exampleOutput = `{\n  "Name": "Nội Thương Ẩn",\n  "Description": "Kinh mạch bị chấn động sau trận chiến ác liệt.",\n  "effects": "Đau nhói mỗi khi vận công, giảm tốc độ hồi phục.",\n  "type": "injury"\n}`;
      } else if (category === 'titles') {
          categoryName = "Danh Hiệu / Uy Danh";
          instructionDesc = "Mô tả nguyên nhân hoặc chiến tích giúp đạt được danh hiệu này.";
          extraInstructions = "\n4. **Trường dữ liệu bắt buộc:** Phải tạo thêm trường `Effect` (Tác dụng thực tế), `Scope` (Khu vực), `Faction` (Phe phái), và `Tone` (Sắc thái).";
          exampleOutput = `{\n  "Name": "Đồ Tể Chợ Đen",\n  "Description": "Kẻ đã nhuộm máu toàn bộ khu chợ đen chỉ trong một đêm.",\n  "Effect": "Gây khiếp sợ cho tội phạm. Hắc bang tự động lùi bước.",\n  "Scope": "Thành phố",\n  "Faction": "Thế giới ngầm",\n  "Tone": "Khiếp sợ"\n}`;
      }

      const currentName = Name || name || "Chưa rõ";
      const currentDesc = Description || description || "Chưa có";
      
      const fanfictionRule = isFanfiction && fanfictionIP ? `\n5. 🔴 [GIAO THỨC ĐỒNG NHÂN]: Thế giới thuộc nguyên tác "${fanfictionIP}". Nếu "${currentName}" là thực thể/vật phẩm/kỹ năng CÓ THẬT trong truyện gốc, BẮT BUỘC MIÊU TẢ ĐÚNG ĐẶC TÍNH CỦA NGUYÊN TÁC!` : '';

      // --- BỘ LỆNH ĐA HÌNH (CHAMELEON PROMPT) CHO AI VIẾT LẠI ---
      const prompt = `
--- YÊU CẦU: TỐI ƯU HÓA MÔ TẢ (LORE REWRITE) ---
Ngươi là một nhà thiết kế hệ thống game (Game Designer) chuyên nghiệp. Nhiệm vụ của ngươi là viết lại mô tả (Tooltip) cho đối tượng sau.

**Thông tin:**
- Bối cảnh chung: ${theme} - ${setting}
- Phân loại: ${categoryName}
- Tên hiện tại: ${currentName}
- Cấp độ/Thứ hạng mục tiêu: ${level || 'Không rõ'} (LƯU Ý: Phải viết mô tả tương xứng với cấp độ này!)
- Mô tả cũ/Ghi chú của người chơi: ${currentDesc}
${storyContextInjection}

--- 🛑 LUẬT LỆ CỐT LÕI (BẤT BUỘC TUÂN THỦ KHI MÔ TẢ) 🛑 ---
${coreRulesStr}

**QUY TẮC NGHIÊM NGẶT (CHỐNG TRUNG NHỊ/CHUUNIBYOU):**
1. **Trọng tâm Mô tả:** ${instructionDesc}
2. **Khống chế Tên (Name) & Sức mạnh:** BẮT BUỘC giữ đúng bản chất và bối cảnh. 🔴 TUYỆT ĐỐI CẤM vi phạm các điều khoản trong [LUẬT LỆ CỐT LÕI] ở trên. Nếu Luật cấm thăng cấp nhanh, cấm ma thuật, thì miêu tả kỹ năng/trạng thái cũng phải thể hiện sự khó khăn, phàm tục tương ứng.
3. 🔴 **ĐỘ DÀI TUYỆT ĐỐI (TOOLTIP PROTOCOL):** CHỈ ĐƯỢC VIẾT TỪ 1 ĐẾN 3 CÂU (Tối đa 40 chữ). Ngươi đang viết ghi chú giao diện Game, KHÔNG PHẢI viết văn kể chuyện! TUYỆT ĐỐI CẤM tóm tắt lại toàn bộ diễn biến.
4. **Định dạng:** Chỉ trả về chuỗi JSON thuần túy (không dùng \`\`\`json markdown).${extraInstructions}${fanfictionRule}

+Ví dụ Output mong muốn:
${exampleOutput}
`;
      // ---------------------------------------------------------------
      
      try {
          const generatedText = await fetchGenericGeminiText(prompt);
          if (generatedText) {
              const jsonStr = generatedText.replace(/```json/g, '').replace(/```/g, '').trim();
              const parsedData = JSON.parse(jsonStr);

              // --- (FIX CHÍ MẠNG) TRỊ BỆNH AI NHÉT FULL JSON VÀO BIẾN EFFECTS ---
              if (parsedData.effects && typeof parsedData.effects === 'string' && parsedData.effects.trim().startsWith('{')) {
                  try {
                      const nestedEffects = JSON.parse(parsedData.effects);
                      // Ưu tiên bóc đúng cái lõi effects, nếu không có thì lấy Description
                      parsedData.effects = nestedEffects.effects || nestedEffects.Description || nestedEffects.Name || "Có ảnh hưởng bất thường.";
                  } catch (e) {
                      console.warn("Đã chặn AI nhét JSON vào effects, nhưng bóc tách thất bại", e);
                  }
              }
              // ------------------------------------------------------------------

              return parsedData; 
          }
      } catch (e) {
          console.error("Lỗi AI Rewrite Generic Lore:", e);
          setModalMessage({ show: true, title: "Lỗi AI", content: "AI không thể viết lại lúc này (Lỗi parse hoặc mạng).", type: "error" });
      } finally {
          setIsGeneratingGenericLore(false);
      }
      return null;
  };

  const handleSaveGenericLore = (updatedData) => {
      // 1. Tự động chuẩn hóa Tags thành mảng cho mọi Kỹ năng (Bao gồm cả Main & NPC)
      if ((editGenericLoreCategory === 'playerSkills' || editGenericLoreCategory === 'npcSkills') && typeof updatedData.Tags === 'string') {
          updatedData.Tags = updatedData.Tags.split(',').map(t => t.trim()).filter(t => t);
      }
      
      // 2. Tự động chuẩn hóa Tên và Mô tả (Chống lỗi ưu tiên sai biến cũ)
      const finalName = updatedData.Name !== undefined ? updatedData.Name : updatedData.name;
      const finalDesc = updatedData.description !== undefined ? updatedData.description : updatedData.Description;
      
      if (editGenericLoreCategory === 'playerStatus' || editGenericLoreCategory === 'npcStatus') {
          updatedData.name = finalName;
          updatedData.Name = finalName;
          updatedData.description = finalDesc;
          updatedData.Description = finalDesc;
      }
      
      if (editGenericLoreCategory === 'playerSkills' || editGenericLoreCategory === 'npcSkills') {
          updatedData.name = finalName;
          updatedData.Name = finalName;
          updatedData.description = finalDesc;
          updatedData.Description = finalDesc;
      }

      // 3. Phân luồng lưu trữ với cơ chế UPSERT thông minh bằng ID
      if (editGenericLoreCategory === 'npcStatus') {
          dispatchKnowledge({
              type: 'UPDATE_NPC_STATUS',
              payload: {
                  npcName: updatedData._npcName, 
                  status: updatedData
              }
          });
      } else if (editGenericLoreCategory === 'npcSkills') {
          dispatchKnowledge({ 
              type: 'UPDATE_NPC_SKILL', 
              payload: { 
                  npcName: updatedData._npcName, 
                  skill: updatedData
              } 
          });
      } else {
          dispatchKnowledge({
              type: 'EDIT_GENERIC_LORE',
              payload: { category: editGenericLoreCategory, id: updatedData.id, newData: updatedData }
          });
      }
      
      setModalMessage({ show: true, title: "Thành Công", content: `Đã cập nhật ${updatedData.Name || updatedData.name || 'thông tin'}.`, type: "success" });
      setShowEditGenericLoreModal(false);
  };


  // (MỚI) Hàm Xóa Kỹ Năng NPC
  const handleRemoveNpcSkill = (npcName, skillName) => {
      dispatchKnowledge({ type: 'UPDATE_NPC_SKILL', payload: { npcName, removeSkillName: skillName } });
  };

  // (MỚI GIAI ĐOẠN 3) Các hàm móc nối cho Nút Sửa / Xóa
  const handleEditGenericLoreClick = (item, category) => {
      setEditingGenericLore(item);
      setEditGenericLoreCategory(category);
      setShowEditGenericLoreModal(true);
  };

  const handleDeleteGenericLoreClick = (item, category) => {
      setConfirmationModal({
          show: true,
          title: `Xác Nhận Xóa`,
          content: `Bạn có chắc chắn muốn xóa vĩnh viễn "${item.Name || item.name}" không? Hành động này không thể hoàn tác.`,
          onConfirm: () => {
              dispatchKnowledge({ type: 'DELETE_GENERIC_LORE', payload: { category, id: item.id } });
              setModalMessage({ show: true, title: "Thành Công", content: `Đã xóa ${item.Name || item.name}.`, type: "success" });
          },
          confirmText: "Xóa Vĩnh Viễn",
          cancelText: "Hủy"
      });
  };

  // (MỚI) Hàm xử lý gọi AI để sinh Lore chi tiết cho NPC
  const handleGenerateNpcLore = async (npcInputData, currentStoryHistory, currentMemories) => {
      setIsGeneratingLore(true);
      const { Name, Description, TrueEgo, Persona, StateOfMind, Boundaries, Goal, Beliefs, Personality, Plan } = npcInputData;
      
      // Lôi Giao thức Đồng Nhân vào để ép AI truy xuất nguyên tác
      const { theme, setting, isFanfiction, fanfictionIP } = gameSettings;

      // (FIX CHÍ MẠNG): Chuyển mảng Plan thành Chuỗi để AI có thể đọc được thay vì hiện [object Object]
      const planString = Array.isArray(Plan) 
          ? Plan.map(p => p.text).join('; ') 
          : (typeof Plan === 'string' ? Plan : "Chưa có.");

      const recentStory = (currentStoryHistory || []).filter(i => i.type === 'story').slice(-5).map(i => i.content).join('\n\n');
      const unpinnedMemories = (currentMemories || []).filter(m => !m.pinned).map(m => `- ${m.content}`).join('\n');
      const storyContextInjection = `\n**DIỄN BIẾN TRUYỆN GẦN NHẤT:**\n${recentStory || "Chưa có."}\n**KÝ ỨC:**\n${unpinnedMemories || "Chưa có."}`;

      // Bơm thẳng mệnh lệnh Đồng nhân vào Prompt
      // Thêm ngữ cảnh Thế Giới/Từ điển/NPC hiện có để AI không bịa hoặc bỏ sót chi tiết
      const worldKnowledgeSnippet = (knowledgeBase.worldKnowledge || []).filter(r => r && r.enabled !== false).slice(-20).map(r => `- ${r.content || r}`).join('\n') || 'Không có.';
      const encyclopediaSnippet = (knowledgeBase.encyclopedia || []).slice(-20).map(e => `- ${e.Keyword || e.keyword || e.name || ''}: ${e.Content || e.content || ''}`).join('\n') || 'Không có.';
      const existingNpc = (knowledgeBase.npcs || []).find(n => ((n.Name || n.name || '').toLowerCase() === (Name || '').toLowerCase()));
      const existingNpcSnippet = existingNpc ? JSON.stringify(existingNpc, null, 2) : 'Không có NPC trùng tên trong hệ thống.';

      const fanfictionRule = isFanfiction && fanfictionIP ? `\n7. 🔴 [GIAO THỨC ĐỒNG NHÂN - KHẮC TINH OOC]: Bối cảnh thuộc nguyên tác "${fanfictionIP}". Nếu "${Name}" là nhân vật CÓ THẬT trong tác phẩm này, NGƯƠI BẮT BUỘC PHẢI TRUY XUẤT DỮ LIỆU GỐC ĐỂ KHÔI PHỤC CHÍNH XÁC [Bản Ngã], [Vỏ Bọc], [Mục Tiêu] của họ. TUYỆT ĐỐI CẤM tự bịa ra tính cách OOC (Out of character) rác rưởi! Chỉ được phép tự sáng tạo nếu đây là nhân vật quần chúng không có trong truyện gốc.` : '';

      const prompt = `
--- YÊU CẦU: CHUẨN HÓA HỒ SƠ NHÂN VẬT (NPC LORE OPTIMIZATION) ---
Ngươi là một nhà thiết kế hệ thống game (Game Designer). Nhiệm vụ của ngươi là "Gọt giũa, Chuẩn hóa và Sáng tạo" hồ sơ của NPC sau đây dựa trên từ khóa gốc hoặc bối cảnh.

**Thông tin đầu vào:**
- Bối cảnh: ${theme} - ${setting}.
- Tên NPC: ${Name}
- Mô tả ngoại hình/thân thế: ${Description || "Chưa có"}
- Bản Ngã (Sự thật): ${TrueEgo || Personality || "Chưa có"}
- Vỏ Bọc (Diễn xuất): ${Persona || "Chưa có"}
- Tình trạng tâm lý hiện tại: ${StateOfMind || "Chưa có"}
- Giới hạn/Đạo đức: ${Boundaries || "Chưa có"}
- Mục tiêu: ${Goal || "Chưa có"}
- Niềm tin: ${Beliefs || "Chưa có"}
- Kế hoạch hiện tại (BẮT BUỘC KẾ THỪA): ${planString}
  +${storyContextInjection}

**LUẬT BẮT BUỘC (NẾU LÀM SAI SẼ BỊ XÓA BỎ):**
1. NẾU THÔNG TIN BỊ TRỐNG: NGƯƠI BẮT BUỘC PHẢI TỰ BỊA RA! Sáng tạo dựa vào Bối cảnh truyện.
2. 🔴 BẢN NGÃ & VỎ BỌC (TỪ KHÓA NGẮN GỌN): "TrueEgo" là TÍNH CÁCH THẬT bên trong. "Persona" là TÍNH CÁCH GIẢ VỜ bên ngoài. ⚠️ LỆNH TỐI THƯỢNG: Hai ô này CHỈ ĐƯỢC PHÉP CHỨA TÍNH TỪ HOẶC CỤM TỪ NGẮN (Tối đa 10-15 chữ. VD: "Lạnh lùng, kiêu ngạo, đa nghi"). TUYỆT ĐỐI CẤM viết thành đoạn văn kể lể hoàn cảnh!
3. 🔴 BẢO VỆ KẾ HOẠCH (PLAN): TUYỆT ĐỐI CẤM xóa bỏ hoặc thay thế kế hoạch bằng các ví dụ vớ vẩn. 
   - NẾU Kế hoạch hiện tại đã có nội dung: Ngươi PHẢI dùng lại nội dung đó và chỉ được phép bổ sung thêm các bước mới logic dựa trên "Diễn biến truyện gần nhất".
   - NẾU Kế hoạch hiện tại trống: Ngươi mới được phép tự bịa ra kế hoạch 1, 2, 3 phù hợp bối cảnh.
4. 🔴 TÌNH TRẠNG HIỆN TẠI: Phải bám sát diễn biến truyện gần nhất để suy luận cảm xúc.
5. 🔴 ĐỘ DÀI: Riêng 2 ô [TrueEgo] và [Persona] chỉ dùng TỪ KHÓA. Các ô còn lại viết SIÊU NGẮN (1-2 câu).
6. Trả về đúng 1 JSON object với các key: Description, TrueEgo, Persona, StateOfMind, Boundaries, Goal, Beliefs, Plan, HeightCm, Age, Occupation.${fanfictionRule}

Ví dụ Output mong muốn (Thực tế, ngắn gọn):
{
  "Description": "Một nữ sinh trung học ngoại hình hiền lành. Thường mặc đồng phục và mang theo cặp xách chứa nhiều sách vở.",
  "TrueEgo": "Nhút nhát, tự ti nhưng rất kiên cường và lương thiện.",
  "Persona": "Thường xuyên xù lông nhím, lạnh lùng, ít nói để bảo vệ bản thân.",
  "StateOfMind": "Đang vô cùng bối rối và có chút cảnh giác khi nhân vật chính đột nhiên tiếp cận.",
  "Boundaries": "Tuyệt đối không chấp nhận các hành động đụng chạm cơ thể suồng sã.",
  "Goal": "Đạt điểm cao trong kỳ thi và tìm được những người bạn chân thành.",
  "Beliefs": "Sự chân thành sẽ đổi lấy được lòng tin từ người khác.",
  "Plan": "Dùng lại hoặc nâng cấp từ Kế hoạch hiện tại đã cho ở trên.",
  "HeightCm": 160,
  "Age": 17,
  "Occupation": "Học sinh trung học"
}
`;
      // -----------------------------------------------------------------

      let response;
      const payload = {
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.5 }, // AI NPC Profile: cần đủ sáng tạo để bịa nhân vật, đủ chính xác để không lệch
          safetySettings: [
              { category: "HARM_CATEGORY_HARASSMENT",        threshold: "BLOCK_NONE" },
              { category: "HARM_CATEGORY_HATE_SPEECH",       threshold: "BLOCK_NONE" },
              { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
              { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
          ]
      };
      try {
          const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_ID}:generateContent?key=`;
          try {
              response = await fetchWithRetry401(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, 60000);
          } catch (e) {
              throw e;
          }

          if (!response || !response.ok) throw new Error("API Failed");
          
          const result = await response.json();
          if (result.candidates && result.candidates[0]?.content?.parts[0]?.text) {
              const rawText = result.candidates[0].content.parts[0].text;
              const jsonMatch = rawText.match(/\{[\s\S]*\}/);
              if (jsonMatch) {
                  const generatedData = JSON.parse(jsonMatch[0]);
                  return generatedData; 
              } else {
                  throw new Error("Không tìm thấy JSON hợp lệ.");
              }
          }
      } catch (error) {
          console.error("Lỗi:", error);
          setModalMessage({ show: true, title: "Lỗi AI", content: "Có lỗi khi gọi AI, vui lòng thử lại.", type: "error" });
      } finally {
          setIsGeneratingLore(false);
      }
      return null;
  };

  const finalPersonality = gameSettings.characterPersonality === 'Tùy chỉnh...'
  ? gameSettings.customCharacterPersonality?.trim() || "Không rõ"
  : gameSettings.characterPersonality;

  const sanitizeDataForFirestore = (data) => {
    if (data === null || typeof data !== 'object') return data;
    if (Array.isArray(data)) return data.map(item => sanitizeDataForFirestore(item));
    const sanitizedObject = {};
    for (const key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
            const value = data[key];
            if (value !== undefined) sanitizedObject[key] = sanitizeDataForFirestore(value);
        }
    }
    return sanitizedObject;
  };

  const openQuickLoreModal = useCallback((item, category) => {
    if (item) {
        const cat = category.toLowerCase();
        // (v24) Với playerStatus, luôn lấy dữ liệu LIVE từ knowledgeBase để có remainingMs mới nhất
        let liveItem = item;
        if (cat === 'playerstatus' && item.id) {
            const found = (knowledgeBase.playerStatus || []).find(s => s.id === item.id);
            if (found) liveItem = found;
        }
        setQuickLoreContent({...liveItem, category: cat}); 
        setShowQuickLoreModal(true);
    } else {
        console.error("openQuickLoreModal was called with an invalid item.");
        setModalMessage({show: true, title: "Lỗi Hiển Thị", content: `Không thể hiển thị thông tin chi tiết.`, type: 'error'});
    }
  }, [knowledgeBase]); 

  const addCoreRule = () => setGameSettings(prev => ({ ...prev, coreRules: [...(prev.coreRules || []), { id: crypto.randomUUID(), content: '' }] }));
  const updateCoreRule = (id, content) => setGameSettings(prev => ({ ...prev, coreRules: prev.coreRules.map(rule => rule.id === id ? { ...rule, content } : rule) }));
  const deleteCoreRule = (id) => setGameSettings(prev => ({ ...prev, coreRules: prev.coreRules.filter(rule => rule.id !== id) }));
  
  // (THAY ĐỔI V9.0.0) Chuyển các hàm này sang dùng dispatchKnowledge
  const addWorldKnowledge = () => dispatchKnowledge({ type: 'ADD_WORLD_KNOWLEDGE' });
  const updateWorldKnowledge = (id, content) => dispatchKnowledge({ type: 'UPDATE_WORLD_KNOWLEDGE', payload: { id, content } });
  const toggleWorldKnowledge = (id) => dispatchKnowledge({ type: 'TOGGLE_WORLD_KNOWLEDGE', payload: { id } });
  const deleteWorldKnowledge = (id) => dispatchKnowledge({ type: 'DELETE_WORLD_KNOWLEDGE', payload: { id } });

  useEffect(() => {
    // SỬA LỖI (v5.7.6): Thêm cơ chế timeout để chống kẹt màn hình "Đang tải..."
    let isMounted = true; // Cờ để tránh set state nếu component đã unmount

    // 1. Đặt timeout làm phương án dự phòng
    const authTimeout = setTimeout(() => {
      if (isMounted && !isAuthReady) {
        console.warn("Auth state check timed out. Forcing app to load.");
        setIsAuthReady(true); // Bắt buộc tải app
      }
    }, 10000); // 10 giây chờ

    // 2. Trình theo dõi xác thực như cũ
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!isMounted) return; // Không làm gì nếu component đã unmount
      
      clearTimeout(authTimeout); // 3. Đã nhận được phản hồi, xóa timeout

      if (user) {
        setUserId(user.uid);
        setIsAuthReady(true);
      } else {
        try {
          if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
            await signInWithCustomToken(auth, __initial_auth_token);
          } else {
            await signInAnonymously(auth);
          }
        } catch (error) {
          console.error("Error during sign-in:", error);
          if (isMounted) {
            console.error('Lỗi xác thực Firebase:', error.message);
          }
        }
      }
      
      if (isMounted) {
        setIsAuthReady(true);
      }
    });

    // 4. Hàm dọn dẹp
    return () => {
      isMounted = false;
      clearTimeout(authTimeout);
      unsubscribe();
    };
  }, []); 

  useEffect(() => {
    if (isAuthReady && userId) {
      const gamesCollectionPath = `artifacts/${appId}/users/${userId}/games`;
      const q = query(collection(db, gamesCollectionPath));
      
      const unsubscribe = onSnapshot(q, (querySnapshot) => {
        const games = [];
        querySnapshot.forEach((doc) => games.push({ id: doc.id, ...doc.data() }) );
        const sortedGames = games.sort((a, b) => {
            const timeA = a.updatedAt?.toDate?.()?.getTime() || 0;
            const timeB = b.updatedAt?.toDate?.()?.getTime() || 0;
            return timeB - timeA;
        });
        setSavedGames(sortedGames);
      }, (error) => {
        console.error("Error fetching saved games:", error);
        setModalMessage({ show: true, title: 'Lỗi Tải Game', content: `Không thể tải danh sách game đã lưu: ${error.message}`, type: 'error' });
      });
      return () => unsubscribe();
    }
  }, [isAuthReady, userId, db, appId]);

  const handleInputChange = useCallback((e) => {
    const { name, value, type, checked } = e.target;
    setGameSettings((prev) => {
        const newSettings = { ...prev, [name]: type === 'checkbox' ? checked : value };
        
        // Tự động chuyển đổi chuỗi Thuần Thục khi đổi Văn Phong
        if (name === "narratorStyle") {
            newSettings.skillMasteryLevels = MASTERY_LEVELS_MAP[value] || MASTERY_LEVELS_MAP['Mặc định (Tùy AI)'];
        }

        // (FIX ĐỘ KHÓ): Tự động điền mô tả chi tiết để minh bạch hóa độ khó cho cả Người chơi lẫn AI
        if (name === "difficulty") {
            if (value === "Dễ") {
                newSettings.difficultyDescription = "Trải nghiệm cốt truyện. Thăng cấp nhanh chóng chỉ sau vài ngày luyện tập. Kẻ địch ngốc nghếch, dễ mắc sai lầm. Tỷ lệ thành công của các mưu kế là 90%. Rất khó bị thương nặng.";
            } else if (value === "Thường") {
                newSettings.difficultyDescription = "Cân bằng. Luyện tập tốn vài tuần đến vài tháng để thấy kết quả. Kẻ địch biết phản kháng logic. Tỷ lệ thành công 60%. Sai lầm sẽ dẫn đến chấn thương nhẹ hoặc mất mát tài sản.";
            } else if (value === "Khó") {
                newSettings.difficultyDescription = "Khắc nghiệt. TUYỆT ĐỐI CẤM thăng cấp kỹ năng nếu skip time dưới 6 THÁNG. Kẻ thù rất thông minh, biết giăng bẫy và lật lọng. Tỷ lệ thành công 30%. Mọi sai lầm đều trả giá bằng chấn thương nặng (gãy xương, nội thương) hoặc khuynh gia bại sản.";
            } else if (value === "Ác Mộng") {
                newSettings.difficultyDescription = "Tàn khốc. TUYỆT ĐỐI CẤM thăng cấp trừ khi bế quan HÀNG NĂM TRỜI hoặc trải qua sinh tử. Kẻ thù áp đảo hoàn toàn về trí tuệ và thế lực. Tỷ lệ thành công 10%. Tài nguyên cực kỳ khan hiếm. Sai 1 ly là GAME OVER hoặc tàn phế vĩnh viễn.";
            } else if (value === "Địa Ngục") {
                newSettings.difficultyDescription = "Tuyệt vọng. AI ĐƯỢC LỆNH HÀNH HẠ NGƯỜI CHƠI. Không có bất kỳ sự may mắn nào. Mọi mưu kế tay không bắt giặc auto thất bại. Thăng cấp là điều không tưởng. Kẻ thù sẽ chủ động săn lùng và bóp nghẹt NVC từ mọi phía. Tỷ lệ thành công 1%.";
            } else if (value === "Tuỳ Chỉnh AI") {
                newSettings.difficultyDescription = ""; 
            }
        }

        if (name === "useCharacterGoal" && !checked) newSettings.characterGoal = '';
        return newSettings;
    });
  }, []);

  const addInitialWorldElement = () => setGameSettings(prev => ({ ...prev, initialWorldElements: [...prev.initialWorldElements, { id: crypto.randomUUID(), type: 'NPC', name: '', description: '', personality: '' }] }));
  const removeInitialWorldElement = (id) => setGameSettings(prev => ({ ...prev, initialWorldElements: prev.initialWorldElements.filter(el => el.id !== id) }));
  const handleInitialElementChange = (index, event) => {
    const { name, value } = event.target;
    setGameSettings(prev => {
        const updatedElements = [...prev.initialWorldElements];
        updatedElements[index] = { ...updatedElements[index], [name]: value };
        return { ...prev, initialWorldElements: updatedElements };
    });
  };

  const handleGenerateInitialElementDescription = async (index) => {
    const element = gameSettings.initialWorldElements[index];
    if (!element || !element.name) { setModalMessage({show: true, title: "Thiếu Tên", content: "Vui lòng nhập tên thực thể trước khi tạo mô tả.", type: "info"}); return; }
    setIsGeneratingInitialElementDesc(prev => ({...prev, [element.id]: true}));
    const { theme, setting } = gameSettings; 
    const personalityInfo = element.type === 'NPC' && element.personality ? `Tính cách NPC đã cho: ${element.personality}.` : 'Tính cách NPC: AI tự quyết định.';
    const promptText = `Chủ đề: '${theme || "Chưa rõ"}', Bối cảnh: '${setting || "Chưa rõ"}', Tên: '${element.name}', Loại: '${element.type}', ${personalityInfo}. Viết một mô tả ngắn (1-3 câu) bằng tiếng Việt cho thực thể này, phong cách tiểu thuyết mạng. Chỉ trả về mô tả.`;
    const generatedText = await fetchGenericGeminiText(promptText);
    if (generatedText) {
        setGameSettings(prev => {
            const updatedElements = [...prev.initialWorldElements];
            updatedElements[index] = { ...updatedElements[index], description: generatedText };
            return { ...prev, initialWorldElements: updatedElements };
        });
    }
    setIsGeneratingInitialElementDesc(prev => ({...prev, [element.id]: false}));
  };
;
;
;

  const fetchGenericGeminiText = useCallback(async (promptText) => {

    
    const payload = { 
        contents: [{ role: "user", parts: [{ text: promptText }] }],
        generationConfig: { temperature: 0.3 }, // fetchGenericGeminiText: tóm tắt, dedup, AI timeline — cần nhất quán, ít sáng tạo
        safetySettings: [
            { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
        ]
    };
    
    let response;
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=`;
    
    try {
        response = await fetchWithTimeout(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, 15000);
    } catch (error) {
        console.error("AI Helper Fetch Error:", error);
        // Retry mạng 1 lần sau 1s
        console.warn('[fetchGenericGeminiText] Lỗi mạng lần 1, thử lại sau 1s...');
        await new Promise(resolve => setTimeout(resolve, 1000));
        try {
            response = await fetchWithTimeout(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, 15000);
        } catch (err2) {
            console.error('[fetchGenericGeminiText] Lần 2 cũng lỗi mạng:', err2.message);
            return null;
        }
    }

    try {
      if (!response) return null;
      const result = await response.json();
      if (result.candidates && result.candidates[0]?.content?.parts[0]?.text) {
        return result.candidates[0].content.parts[0].text.trim();
      } else {
        console.warn("AI Helper failed:", result.error?.message);
        return null;
      }
    } catch (error) {
      console.error("AI Helper JSON Parse Error:", error);
      return null;
    }
  }, []); // fetchGenericGeminiText - no external deps needed

const normalizeWorldEventTag = async (rawEventData) => {
    const prompt = `Bạn là hệ thống chuẩn hóa thẻ WORLD_EVENT_UPDATE cho game nhập vai.
Dưới đây là dữ liệu thô mà AI đã xuất ra:
${JSON.stringify(rawEventData, null, 2)}

Hãy trả về một JSON object duy nhất, không lẫn text thêm, với các trường sau:
{
  "event_name": "...",
  "status": "Đang diễn ra" | "Leo thang" | "Đã kết thúc" | "Tạm lắng" | "Nguy cấp" | "Sắp diễn ra",
  "description": "...",
  "macroOutcome": "...",
  "microOutcome": "...",
  "deadline_days": số thực hoặc null
}

Quy tắc:
- Nếu status chứa thông tin "Còn X..." hoặc "Đếm ngược...", hãy trích xuất deadline_days tương ứng và đưa status về "Đang diễn ra".
- Nếu output chỉ chứa một câu outcome chung, chuyển nó vào macroOutcome và để microOutcome là chuỗi rỗng.
- Giữ nguyên event_name nếu có, chỉ sửa whitespace/dấu ngoặc thừa nếu cần.
- Nếu không xác định được deadline_days, gõ null.
- Chỉ trả về JSON hợp lệ.`;

    try {
        const result = await fetchGenericGeminiText(prompt);
        if (!result) return rawEventData;
        let parsed = null;
        try {
            parsed = JSON.parse(result.trim());
        } catch (firstError) {
            const jsonMatch = result.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                parsed = JSON.parse(jsonMatch[0]);
            }
        }
        if (!parsed || typeof parsed !== 'object') return rawEventData;
        return {
            event_name: parsed.event_name || rawEventData.event_name || rawEventData.EventName || rawEventData.Name || '',
            status: parsed.status || rawEventData.status || rawEventData.Status || '',
            description: parsed.description || rawEventData.description || rawEventData.Description || rawEventData.outcome || rawEventData.Outcome || '',
            macroOutcome: parsed.macroOutcome || rawEventData.macroOutcome || rawEventData.MacroOutcome || rawEventData.outcome || rawEventData.Outcome || '',
            microOutcome: parsed.microOutcome || rawEventData.microOutcome || rawEventData.MicroOutcome || '',
            deadline_days: parsed.deadline_days != null ? parsed.deadline_days : (rawEventData.deadline_days != null ? Number(rawEventData.deadline_days) : null)
        };
    } catch (error) {
        console.error('Lỗi chuẩn hóa world event bằng AI:', error);
        return rawEventData;
    }
};

// ========== HÀM MỚI: PHÂN TÍCH INTERLUDE BẰNG AI ==========
// Hàm phân tích interlude bằng AI (dùng chính fetchGenericGeminiText)
const analyzeInterludeWithAI = async (interludeContent, typeKey) => {
    const prompt = `Bạn là một hệ thống phân tích sự kiện trong game. Dưới đây là một đoạn văn (INTERLUDE) mô tả một cảnh xảy ra ở nơi khác, không liên quan trực tiếp đến nhân vật chính.

Nội dung: """${interludeContent}"""

Hãy phân tích và trả về một JSON object duy nhất, không có bất kỳ văn bản nào khác, theo cấu trúc sau:
{
  "isGlobalEvent": true/false,  // true nếu sự kiện này được công khai, nhiều người biết đến, ảnh hưởng đến cộng đồng/xã hội; false nếu chỉ là hành động bí mật của cá nhân/nhóm nhỏ
  "macroOutcome": "Mô tả hệ quả vĩ mô (tác động đến xã hội, tổ chức, dư luận, hoặc khu vực rộng lớn). Nếu không có, để chuỗi rỗng.",
  "microOutcome": "Mô tả hệ quả vi mô (tác động đến một cá nhân hoặc nhóm nhỏ cụ thể). Nếu thực sự không có, hãy ghi 'Không có hệ quả vi mô rõ rệt'."
}

Quy tắc xác định isGlobalEvent:
- Là sự kiện công khai nếu: có dấu hiệu lan truyền rộng rãi (tin đồn, báo chí, mạng xã hội, cảnh báo công cộng, ảnh hưởng đến nhiều người, chính quyền ban bố, v.v.)
- Không phải sự kiện công khai nếu: chỉ có một vài người biết, hành động bí mật, cá nhân đang quan sát, âm mưu chưa bại lộ.

Lưu ý: Chỉ trả về JSON hợp lệ.`;

    try {
        const result = await fetchGenericGeminiText(prompt);
        if (!result) return { isGlobalEvent: false, macroOutcome: '', microOutcome: '' };
        const jsonMatch = result.match(/\{[\s\S]*\}/);
        if (!jsonMatch) return { isGlobalEvent: false, macroOutcome: '', microOutcome: '' };
        const parsed = JSON.parse(jsonMatch[0]);
        return {
            isGlobalEvent: parsed.isGlobalEvent === true,
            macroOutcome: parsed.macroOutcome || '',
            microOutcome: parsed.microOutcome || ''
        };
    } catch (error) {
        console.error('Lỗi phân tích interlude bằng AI:', error);
        return { isGlobalEvent: false, macroOutcome: '', microOutcome: '' };
    }
};

  const handleFetchSuggestions = async (fieldType) => {
    setIsFetchingSuggestions(true);
    setShowSuggestionsModal({ show: true, fieldType, suggestions: [], isLoading: true, title: fieldType === 'theme' ? "✨ Gợi Ý Chủ Đề" : "✨ Gợi Ý Bối Cảnh" });
    let promptText = '';
    if (fieldType === 'theme') promptText = "Gợi ý 5 chủ đề độc đáo (tiếng Việt) cho game phiêu lưu văn bản, phong cách tiểu thuyết mạng. Mỗi chủ đề trên một dòng. Chỉ trả về chủ đề.";
    else if (fieldType === 'setting') {
      const currentTheme = gameSettings.theme || 'phiêu lưu chung';
      promptText = `Gợi ý 5 bối cảnh (tiếng Việt) cho game có chủ đề '${currentTheme}', phong cách tiểu thuyết mạng. Mỗi bối cảnh trên một dòng. Chỉ trả về bối cảnh.`;
    }
    const suggestionsText = await fetchGenericGeminiText(promptText);
    if (suggestionsText) {
      const suggestionsArray = suggestionsText.split('\n').map(s => s.trim()).filter(s => s);
      setShowSuggestionsModal(prev => ({ ...prev, suggestions: suggestionsArray, isLoading: false }));
    } else setShowSuggestionsModal(prev => ({ ...prev, suggestions: [], isLoading: false })); 
    setIsFetchingSuggestions(false);
  };
  
  const handleGenerateBackstory = async () => {
    setIsGeneratingContent(true);
    const { characterName, characterGender, theme, setting, characterPersonality } = gameSettings; 
    const promptText = `Tên='${characterName || 'NV chính'}', Giới tính='${characterGender}', Tính cách='${finalPersonality}', Chủ đề='${theme || 'Chưa rõ'}', Bối cảnh='${setting || 'Chưa rõ'}. Viết một tiểu sử ngắn (2-3 câu, tiếng Việt) cho nhân vật này, văn phong tiểu thuyết mạng. Chỉ trả về tiểu sử.`;
    const backstoryText = await fetchGenericGeminiText(promptText);
    if (backstoryText) setGameSettings(prev => ({ ...prev, characterBackstory: backstoryText }));
    setIsGeneratingContent(false);
  };

  const handleGenerateDifficultyDescription = async () => {
    setIsGeneratingDifficultyDesc(true);
    const { theme, setting } = gameSettings;
    const promptText = `Chủ đề='${theme || "Chưa rõ"}', bối cảnh='${setting || "Chưa rõ"}'. Viết mô tả ngắn (1-2 câu, tiếng Việt) về độ khó "Tuỳ Chỉnh AI" cho game, văn phong tiểu thuyết mạng. Chỉ trả về mô tả.`;
    const descText = await fetchGenericGeminiText(promptText);
    if (descText) setGameSettings(prev => ({ ...prev, difficultyDescription: descText }));
    setIsGeneratingDifficultyDesc(false);
  };

  const handleGenerateGoal = async () => {
    setIsGeneratingGoal(true);
    const { theme, setting, characterPersonality, characterBackstory } = gameSettings; 
    const promptText = `Chủ đề='${theme}', Bối cảnh='${setting}', Tính cách='${finalPersonality}', Tiểu sử='${characterBackstory}'. Gợi ý 3-4 mục tiêu/động lực (tiếng Việt) cho nhân vật. Mỗi mục tiêu trên một dòng.`;
    const generatedText = await fetchGenericGeminiText(promptText);
    if (generatedText) {
        const suggestionsArray = generatedText.split('\n').map(s => s.trim()).filter(s => s);
        setShowSuggestionsModal({ show: true, fieldType: 'characterGoal', suggestions: suggestionsArray, isLoading: false, title: "✨ Gợi Ý Mục Tiêu/Động Lực" });
    }
    setIsGeneratingGoal(false);
  };

  const handleGenerateCharacterName = async () => {
    setIsGeneratingCharacterName(true);
    const { theme, characterGender } = gameSettings;
    
    // (FIX V17.3.2) Đổi prompt ép AI phải trả về Họ và Tên đầy đủ
    const promptText = `Chủ đề='${theme || "Chưa rõ"}', giới tính='${characterGender}'. Gợi ý MỘT HỌ VÀ TÊN ĐẦY ĐỦ cho nhân vật chính (tiếng Việt, ví dụ: Bảo Huy, Trần Mộng Tuyết, Lãnh Vô Tình...) phong cách tiểu thuyết mạng phù hợp bối cảnh. CHỈ trả về đúng họ tên, tuyệt đối không giải thích thêm.`;
    
    const generatedName = await fetchGenericGeminiText(promptText);
    if (generatedName) {
        // Cạo sạch dấu ngoặc kép thừa nếu AI lỡ tay sinh ra (VD: "Bảo Huy" -> Bảo Huy)
        const cleanName = generatedName.split('\n')[0].replace(/["'*]/g, '').trim();
        setGameSettings(prev => ({ ...prev, characterName: cleanName }));
    }
    setIsGeneratingCharacterName(false);
  };

  const handleGenerateInitialSkill = async () => {
    setIsGeneratingInitialSkill(true);
    const { theme, characterBackstory } = gameSettings;
    const promptText = `Chủ đề='${theme || "Chưa rõ"}', tiểu sử='${characterBackstory || "Chưa rõ"}'. Gợi ý MỘT kỹ năng khởi đầu phù hợp (tiếng Việt). Chỉ trả về tên kỹ năng.`;
    const generatedSkill = await fetchGenericGeminiText(promptText);
    if (generatedSkill) setGameSettings(prev => ({ ...prev, preferredInitialSkill: generatedSkill.split('\n')[0].trim() }));
    setIsGeneratingInitialSkill(false);
  };

  const handleGenerateSuggestedActions = async () => {
    setIsGeneratingSuggestedActions(true);
    setSuggestedActionsList([]);
    const lastStoryItem = storyHistory.filter(item => item.type === 'story').pop()?.content || "Chưa có diễn biến.";
    
    // (FIX LỖI TỪ DISCORD) Đặt giới hạn cho AI để nó không đẻ ra quá nhiều gợi ý Seggg
    const nsfwLimiter = " LƯU Ý BẮT BUỘC: TUYỆT ĐỐI CẤM đưa ra quá 1 lựa chọn mang thiên hướng tình dục/lãng mạn. Các lựa chọn còn lại BẮT BUỘC phải tập trung vào sinh tồn, điều tra, cốt truyện chính hoặc sinh hoạt đời thường.";
    
    const promptText = `Bối cảnh: ${lastStoryItem}. Tính cách NV: ${finalPersonality}. Mục tiêu: ${gameSettings.characterGoal || 'Chưa rõ'}. Gợi ý 3-4 hành động ngắn gọn, phù hợp (tiếng Việt). Mỗi gợi ý trên một dòng.${nsfwLimiter}`;
    const suggestionsText = await fetchGenericGeminiText(promptText);
    if (suggestionsText) {
        const suggestionsArray = suggestionsText.split('\n').map(s => s.trim()).filter(s => s);
        setSuggestedActionsList(suggestionsArray);
        setShowSuggestedActionsModal(true);
    }
    setIsGeneratingSuggestedActions(false);
  };

  const handleAuditMissingTags = async (selectedTargets, isBackground = false) => {
    if (!isBackground) setIsAuditing(true);
    try {
        // --- PHẦN 1: KHAI BÁO INSTRUCTIONS ---
        let instructions = [];
        let allowedPrefixes = [];
        if (selectedTargets.includes('inventory')) {
            instructions.push("- Balo/Vật phẩm: Xuất thẻ [ITEM_AQUIRED: Name=\"...\", Description=\"...\", Type=\"...\"] hoặc [ITEM_CONSUMED: Name=\"...\"] hoặc [ITEM_UPDATED: Name=\"...\", Uses=...]");
            allowedPrefixes.push('ITEM_');
        }
        if (selectedTargets.includes('skills')) {
            instructions.push(`- Kỹ năng/Tu vi: Xuất thẻ [SKILL_LEVEL_UP: Name="...", NewTier="(CHỈ ĐƯỢC CHỌN: Cơ Bản/Sơ Cấp/Trung Cấp/Cao Cấp/Đỉnh Cấp/Siêu Cấp)", NewLevel="(🔴 BẮT BUỘC CHỌN 1 NẤC TỪ CHUỖI NÀY: ${gameSettings.skillMasteryLevels})", NewDescription="..."] hoặc [SKILL_LEARNED: Name="...", Tier="...", Level="(CHỌN NẤC ĐẦU TIÊN TRONG CHUỖI TRÊN)", Description="Mô tả chi tiết", Type="..."]\n 🔴 LỆNH TỬ HÌNH: TUYỆT ĐỐI CẤM nhét cảnh giới (Trúc Cơ, Kim Đan) hay phẩm chất (Thất Phẩm) vào ô Level hoặc Tier của Kỹ năng! TUYỆT ĐỐI CẤM dùng từ 'Sơ Học', 'Tiểu Thành' nếu chúng không có mặt trong chuỗi Thuần Thục ở trên!`);
            allowedPrefixes.push('SKILL_');
        }
        if (selectedTargets.includes('status')) {
            const existingStatuses = knowledgeBase.playerStatus?.length > 0
                ? knowledgeBase.playerStatus.map(s => `"${s.name}" (${s.type || 'neutral'}, còn: ${s.remainingMs != null ? Math.ceil(s.remainingMs/3600000)+'h' : (s.duration || 'vô hạn')})`).join(', ')
                : 'Không có';
            instructions.push(`- Trạng thái cơ thể/tinh thần (Main/NPC):
  ĐANG CÓ: ${existingStatuses}
  → Thêm mới (Main): [STATUS_APPLIED_SELF: name="Tên ngắn", description="Mô tả", type="buff/debuff/injury/neutral", duration="X hour/X day/vô hạn", effects="Tác động BẮT BUỘC", source="Nguồn gốc BẮT BUỘC"]
  → Cập nhật trạng thái CÓ SẴN (KHÔNG tạo mới trùng tên): [STATUS_UPDATED_SELF: Name="Tên GỐC giống hệt", NewDescription="...", Effects="..."]
  → Xóa/Khỏi (Main): [STATUS_CURED_SELF: Name="Tên GỐC"]
  → Thêm mới (NPC): [STATUS_APPLIED_NPC: NPC="Tên NPC", Name="Tên ngắn", Description="...", Type="injury/buff/debuff", Duration="...", Effects="BẮT BUỘC"]
  → Xóa/Khỏi (NPC): [STATUS_CURED_NPC: NPC="Tên NPC", Name="Tên GỐC"]
  🔴 TUYỆT ĐỐI CẤM tạo STATUS_APPLIED_SELF trùng tên với bất kỳ tên nào trong danh sách ĐANG CÓ ở trên!`);
            allowedPrefixes.push('STATUS_', 'NPC_STATUS_');
        }
        if (selectedTargets.includes('npc')) {
            instructions.push("- Nhân vật (NPC):\n + NẾU LÀ NPC MỚI -> Xuất [LORE_NPC: Name=\"...\", TrueEgo=\"(Bản chất thật)\", Persona=\"(Vỏ bọc giao tiếp)\"]\n + NẾU LÀ NPC CŨ -> Kiểm tra nếu THIẾU hoặc CẦN ĐỔI Bản ngã/Vỏ bọc/Tâm lý -> BẮT BUỘC xuất [NPC_STATE_UPDATE: NPC=\"...\", State=\"Tâm lý hiện tại\"] và [NPC_PERSONA_UPDATE: NPC=\"...\", Persona=\"Vỏ bọc mới (TỪ KHÓA)\"].\n + Cập nhật Kế hoạch -> Xuất [NPC_PLAN_UPDATE: NPC=\"...\", Plan=\"...\"]");
            allowedPrefixes.push('LORE_NPC', 'RELATIONSHIP_', 'NPC_RELATIONSHIP_', 'NPC_MEMORY_', 'NPC_PLAN_', 'NPC_CORE_', 'NPC_STATE_', 'NPC_PERSONA_');
        }
        if (selectedTargets.includes('world')) {
            const currentWorldEvents = knowledgeBase.worldEvents?.map(e => e.event_name).join(', ') || 'Không có';
            instructions.push(`- Thế giới/Địa điểm: Xuất thẻ [LORE_LOCATION: Name="...", Description="..."] hoặc [WORLD_EVENT_UPDATE: event_name="TÊN PHẢI GIỐNG HỆT tên đã có nếu là cập nhật", status="Đang diễn ra | Leo thang | Đã kết thúc | Tạm lắng | Nguy cấp", description="Mô tả ngắn gọn sự kiện này là gì, bối cảnh ra sao (2-3 câu)", macroOutcome="Tác động xã hội/thế giới", microOutcome="Tác động lên nhân vật", deadline_days="số ngày hoặc bỏ trống"]
  → DÙNG WORLD_EVENT_UPDATE cho biến cố có tác động rộng, nhiều người cùng biết, hoặc ảnh hưởng đến phe phái/quốc gia/vùng đất trong thế giới.
  → Ví dụ: khủng bố tấn công gây chấn động cả thành phố, đại dịch lan rộng, khe nứt bị vỡ để quái vật tràn ra ngoài, ngày lễ thức tỉnh hàng năm trỗi dậy sức mạnh mới.
  → KHÔNG dùng WORLD_EVENT_UPDATE cho sự kiện chỉ liên quan riêng một NPC, một căn phòng, một vật phẩm hoặc một câu chuyện nội bộ.
  → DÙNG AI để đánh giá sự kiện thế giới, không dựa vào keyword cứng; nếu nhiều người biết và nó ảnh hưởng rộng, thì vẫn là sự kiện thế giới.
  ⚠️ SỰ KIỆN THẾ GIỚI ĐÃ CÓ: ${currentWorldEvents}
  🔴 TRƯỚC KHI XUẤT WORLD_EVENT_UPDATE, TỰ HỎI: "Sự kiện này có trùng tên hoặc cùng chủ đề với danh sách trên không? Chúng có thực sự là MỘT sự kiện hay là hai sự kiện khác nhau?" → Nếu trùng/tương tự: CẬP NHẬT thẻ cũ (dùng đúng tên cũ). → Nếu hoàn toàn độc lập và mới: mới được tạo thẻ mới.`);
            allowedPrefixes.push('LORE_LOCATION', 'WORLD_EVENT_UPDATE', 'ENCYCLOPEDIA_');
        }
        if (selectedTargets.includes('titles')) {
            instructions.push("- Danh hiệu/Uy danh: Xuất thẻ [TITLE_ACQUIRED: Name=\"...\", Description=\"Lý do đạt được\", Scope=\"...\", Faction=\"...\", Tone=\"...\", Effect=\"Tác dụng thực tế\"]");
            allowedPrefixes.push('TITLE_ACQUIRED', 'TITLE_UPDATED');
        }

        const currentSkills = knowledgeBase.playerSkills?.map(s => s.Name).join(', ') || 'Không có';
        const currentStatuses = knowledgeBase.playerStatus?.length > 0
            ? knowledgeBase.playerStatus.map(s => `"${s.name}"(${s.type||'neutral'},còn:${s.remainingMs!=null?Math.ceil(s.remainingMs/3600000)+'h':(s.duration||'vô hạn')})`).join(', ')
            : 'Không có';
        const currentInventory = knowledgeBase.inventory?.map(i => i.Name).join(', ') || 'Không có';
        const currentNpcs = knowledgeBase.npcs?.map(n => n.Name).join(', ') || 'Không có';
        const currentLocations = knowledgeBase.locations?.map(l => l.Name).join(', ') || 'Không có';
        const currentTitles = knowledgeBase.titles?.map(t => t.Name).join(', ') || 'Không có';
        const currentWorldEvents = knowledgeBase.worldEvents?.map(e => `"${e.event_name}"`).join(', ') || 'Không có';

        // --- PHẦN 2: GỌI AI KIỂM TOÁN THÔNG MINH (1 LẦN DUY NHẤT) ---
        // Lấy 6 lượt gần nhất để AI có đủ context
        const recentHistory = storyHistory.slice(-6)
            .map(item => `[${item.type === 'story' ? 'TRUYỆN' : 'HÀNH ĐỘNG'}]: ${item.content?.slice(0, 800) || ''}`)
            .join('\n\n---\n\n');

        // Radar dùng SYSTEM_PROMPT_RADAR — nhẹ, tập trung vào chống trùng
        // Lấy tóm tắt các ký ức hiện có để AI đánh giá MEMORY_ADD có trùng không
        const currentMemorySummary = memories.length > 0
            ? memories.slice(0, 20).map((m, i) => `${i+1}. "${m.content?.slice(0, 120) || ''}"${m.pinned ? ' [GHIM]' : ''}`).join('\n')
            : 'Chưa có ký ức nào.';

        const auditPrompt = `${SYSTEM_PROMPT_RADAR}

📋 DỮ LIỆU HIỆN CÓ (KHÔNG ĐƯỢC XUẤT LẠI CÁC MỤC NÀY TRỪ KHI CẬP NHẬT):
- Kỹ năng đã có: ${currentSkills}
- Trạng thái đang có: ${currentStatuses}
- Vật phẩm đã có: ${currentInventory}
- NPC đã có: ${currentNpcs}
- Địa điểm đã có: ${currentLocations}
- Danh hiệu đã có: ${currentTitles}
- Sự kiện thế giới đã có: ${currentWorldEvents}

🧠 KÝ ỨC NHÂN VẬT HIỆN CÓ (20 gần nhất — ĐỌC KỸ TRƯỚC KHI XUẤT MEMORY_ADD):
${currentMemorySummary}

📖 LỊCH SỬ GẦN ĐÂY CẦN KIỂM TRA:
${recentHistory}

🎯 NHIỆM VỤ: Đọc lịch sử trên và xuất thẻ lệnh cho những thứ THỰC SỰ MỚI hoặc CẦN CẬP NHẬT:
${instructions.join('\n')}

🔴 QUY TẮC CHỐNG TRÙNG LẶP (BẮT BUỘC):
1. NẾU tên đã có trong danh sách "Dữ liệu hiện có" → TUYỆT ĐỐI CẤM xuất thẻ tạo mới cho nó.
2. Chỉ xuất thẻ CẬP NHẬT (UPDATE/LEVEL_UP) nếu có thay đổi rõ ràng trong lịch sử.
3. Chỉ xuất thẻ cho những thứ XUẤT HIỆN TRONG LỊCH SỬ TRÊN, không suy diễn thêm.
4. Nếu không có gì mới/thay đổi → chỉ ghi: OK

🔴 QUY TẮC ĐẶC BIỆT CHO MEMORY_ADD (BẮT BUỘC ĐỌC KỸ):
Trước khi xuất bất kỳ thẻ MEMORY_ADD nào, tự hỏi 2 câu hỏi:
  A) "Nội dung ký ức này có trùng ý/trùng sự kiện với một ký ức đã có trong danh sách KÝ ỨC HIỆN CÓ không?"
  B) "Thông tin này có phải là CẬP NHẬT (thêm chi tiết mới, kết quả mới) so với ký ức cũ, hay chỉ lặp lại điều đã biết?"
  → Nếu TRÙNG HOÀN TOÀN (cùng sự kiện, không có thông tin mới) → TUYỆT ĐỐI CẤM xuất MEMORY_ADD này.
  → Nếu CÓ THÔNG TIN MỚI bổ sung cho sự kiện đã ghi → ĐƯỢC PHÉP xuất MEMORY_ADD, nội dung phải tập trung vào phần MỚI chưa có.
  → Nếu là sự kiện hoàn toàn mới chưa có trong ký ức → PHẢI xuất MEMORY_ADD như bình thường.

🔴 QUY TẮC ĐẶC BIỆT CHO SỰ KIỆN THẾ GIỚI (WORLD_EVENT_UPDATE):
Trước khi xuất bất kỳ thẻ WORLD_EVENT_UPDATE nào, hãy tự hỏi:
  A) "Sự kiện này có trùng tên hoặc cùng chủ đề với một sự kiện đã có không?"
  B) "Sự kiện này và sự kiện [tên đã có] có thực sự là một không, hay đây là hai sự kiện hoàn toàn khác nhau?"
  → Nếu trùng hoặc tương tự → chỉ cập nhật status/outcome của thẻ cũ (dùng đúng tên cũ), KHÔNG tạo thẻ mới.
  → Nếu hoàn toàn mới và độc lập → mới được tạo thẻ mới.

🔴 FORMAT: Chỉ xuất thẻ lệnh trong ngoặc vuông. TUYỆT ĐỐI CẤM viết văn xuôi hay giải thích.`;

        let fullRawText = "";
        const payload = {
            contents: [{ role: "user", parts: [{ text: auditPrompt }] }],
            generationConfig: { temperature: 0.1 },
            safetySettings: [
                { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
            ]
        };
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_ID}:generateContent?key=`;
        let response = await fetchWithRetry401(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, 60000);
        if (response && response.ok) {
            const result = await response.json();
            if (result.candidates?.[0]?.content?.parts?.[0]?.text) {
                fullRawText = result.candidates[0].content.parts[0].text;
            }
        }

        // --- PHẦN 3: LOGIC XỬ LÝ KẾT QUẢ (ĐÃ NÂNG CẤP BỘ LỌC) ---
        let rawText = fullRawText.trim();
        
        // 🔥 LỚP PHÒNG THỦ 1: Lọc sạch chuỗi text gốc trước khi đưa vào Cập nhật State toàn cục
        if (rawText.includes("Lỗi Logic") || rawText.toLowerCase().includes("undefined")) {
            rawText = rawText.split('\n')
                .filter(line => !line.includes("Lỗi Logic") && !line.toLowerCase().includes("undefined"))
                .join('\n')
                .trim();
        }
        
        if (rawText.toUpperCase() === 'OK' || rawText === '' || rawText === 'OK\nOK\nOK\nOK\nOK') {
            // Chỉ push log hệ thống và hiện Modal nếu NGƯỜI CHƠI BẤM TAY
            if (!isBackground) {
            setStoryHistory(prev => [...prev, { type: 'system', content: '📡 Radar quét hoàn tất. Không phát hiện thẻ lệnh nào bị bỏ sót ở lượt trước.', id: crypto.randomUUID() }]);
            setModalMessage({ show: true, title: "Radar Hoàn Tất", content: "Không phát hiện thẻ lệnh nào bị sót.", type: "success" });
            }
        } else {
            // State gốc sẽ sạch sẽ vì rawText đã được thanh tẩy ở Lớp 1
            // (SỬA LỖI v49.0 - MERGE THÔNG MINH MEMORY_ADD): 3 trường hợp xử lý:
            //   1. Trùng hoàn toàn (>=80% keyword) → bỏ qua hoàn toàn
            //   2. Có thông tin mới bổ sung (30-79% keyword) → xóa thẻ cũ + merge nội dung vào thẻ mới
            //   3. Sự kiện mới hoàn toàn (<30% keyword) → giữ nguyên, thêm bình thường
            const radarTextFiltered = (() => {
                const memoryTagRegex = /\[\s*MEMORY_ADD\s*:[^\]]*\]/gi;
                const foundMemoryTags = rawText.match(memoryTagRegex) || [];
                if (foundMemoryTags.length === 0) return rawText;

                // Hàm trích nội dung từ thẻ [MEMORY_ADD: "..."]
                const extractMemContent = (tag) => {
                    const inner = tag.replace(/^\[\s*MEMORY_ADD\s*:\s*/i, '').replace(/\]$/, '').trim();
                    return inner.replace(/^["']|["']$/g, '').trim();
                };

                // Hàm tính % overlap keyword (chỉ dùng lowercase để so sánh)
                const calcOverlap = (textA, textB) => {
                    const wordsA = new Set(textA.toLowerCase().split(/\s+/).filter(w => w.length > 3));
                    const wordsB = textB.toLowerCase().split(/\s+/).filter(w => w.length > 3);
                    if (wordsA.size === 0) return 0;
                    const matchCount = wordsB.filter(w => wordsA.has(w)).length;
                    return matchCount / wordsA.size;
                };

                let filtered = rawText;
                // Danh sách các thẻ cần merge (xử lý ngoài parseGemini)
                const mergeQueue = []; // { tag, newContent, matchedMemory }

                foundMemoryTags.forEach(tag => {
                    const newContent = extractMemContent(tag);
                    if (!newContent) return;

                    let bestOverlap = 0;
                    let bestMemory = null;
                    memories.forEach(m => {
                        const overlap = calcOverlap(newContent, m.content || '');
                        if (overlap > bestOverlap) {
                            bestOverlap = overlap;
                            bestMemory = m;
                        }
                    });

                    if (bestOverlap >= 0.8) {
                        // Trùng hoàn toàn → bỏ thẻ này, không thêm gì
                        console.log('[Radar MEMORY] Trùng hoàn toàn, bỏ qua:', newContent.substring(0, 60));
                        filtered = filtered.replace(tag, '');
                    } else if (bestOverlap >= 0.3 && bestMemory) {
                        // Có thông tin mới → cần merge: bỏ thẻ gốc khỏi filtered (để parseGemini không xử lý)
                        // rồi tự tay xóa ký ức cũ + thêm ký ức đã merge vào queue
                        console.log('[Radar MEMORY] Có thông tin mới, sẽ merge:', newContent.substring(0, 60));
                        filtered = filtered.replace(tag, '');
                        mergeQueue.push({ newContent, matchedMemory: bestMemory });
                    }
                    // Còn lại (<30% overlap) → giữ nguyên tag trong filtered, parseGemini xử lý bình thường
                });

                // Xử lý merge queue: xóa ký ức cũ + thêm ký ức đã gộp
                if (mergeQueue.length > 0) {
                    mergeQueue.forEach(({ newContent, matchedMemory }) => {
                        // Xóa ký ức cũ bị thiếu thông tin
                        setMemories(prev => prev.filter(m => m.id !== matchedMemory.id));
                        // Thêm ký ức mới đã gộp: ưu tiên giữ thông tin cũ, bổ sung thông tin mới
                        const oldText = matchedMemory.content || '';
                        // Loại bỏ phần trùng lặp, chỉ thêm phần mới
                        const newWordsSet = new Set(newContent.toLowerCase().split(/\s+/));
                        const uniqueOldSentences = oldText.split(/[.!?。！？]/).filter(s => {
                            const sWords = s.toLowerCase().split(/\s+/).filter(w => w.length > 3);
                            const overlap = sWords.filter(w => newWordsSet.has(w)).length / Math.max(sWords.length, 1);
                            return overlap < 0.5; // Giữ câu không bị trùng với nội dung mới
                        }).join('. ').trim();
                        const mergedContent = newContent + (uniqueOldSentences ? (' ' + uniqueOldSentences) : '');
                        addMemory(mergedContent.trim(), knowledgeBase.worldKnowledge || []);
                        console.log('[Radar MEMORY] Đã merge:', mergedContent.substring(0, 80));
                    });
                }

                return filtered.trim();
            })();
            await parseGeminiResponseAndUpdateState(radarTextFiltered, knowledgeBase, dispatchKnowledge);
            
            let readableLogs = [];
            const tagBlocks = rawText.split(/[\[【［]/);
            
            tagBlocks.forEach(block => {
                if (!block.trim()) return;
                const contentOnly = block.split(/[\]】］]/)[0];
                
                // 🔥 LỚP PHÒNG THỦ 2: Bỏ qua khối thẻ nếu nội dung thô bên trong chứa chữ lỗi
                if (contentOnly.includes("Lỗi Logic") || contentOnly.toLowerCase().includes("undefined")) return;

                const parsedData = parseKeyValueString(contentOnly) || {};
                const targetName = parsedData.Name || parsedData.name || parsedData.NPC || parsedData.SubjectNPC || parsedData.OldName || parsedData.Keyword || parsedData.event_name;
                if (!targetName) return;
                
                // 🔥 LỚP PHÒNG THỦ 3: Kiểm tra sâu, nếu tên thực thể bị dính chữ lỗi thì loại bỏ luôn
                if (typeof targetName === 'string' && (targetName.includes("Lỗi Logic") || targetName.toLowerCase().includes("undefined"))) {
                    return;
                }
                
                const tagMatch = contentOnly.match(/^\s*([A-Z_]+)/i);
                const tagName = tagMatch ? tagMatch[1].toUpperCase() : '';

                let actionPrefix = '⚙️ Lệnh Xử Lý';
                if (tagName.includes('SKILL_LEVEL_UP')) actionPrefix = '🟡 Thăng cấp Kỹ năng';
                else if (tagName.includes('SKILL_LEARNED')) actionPrefix = '🟢 Học Kỹ năng';
                else if (tagName.includes('ITEM_AQUIRED') || tagName.includes('ITEM_ACQUIRED')) actionPrefix = '🟢 Thêm Vật phẩm';
                else if (tagName.includes('ITEM_CONSUMED')) actionPrefix = '🔴 Xóa Vật phẩm';
                else if (tagName.includes('ITEM_UPDATED')) actionPrefix = '🟡 Cập nhật Vật phẩm';
                else if (tagName.includes('STATUS_APPLIED_NPC') || tagName === 'NPC_STATUS_APPLIED') actionPrefix = '🔴 Thêm Trạng thái NPC';
                else if (tagName.includes('STATUS_CURED_NPC') || tagName === 'NPC_STATUS_CURED' || tagName.includes('STATUS_EXPIRED_NPC')) actionPrefix = '🟢 Xóa Trạng thái NPC';
                else if (tagName.includes('STATUS_UPDATED_NPC') || tagName === 'NPC_STATUS_UPDATED') actionPrefix = '🟡 Cập nhật Trạng thái NPC';
                else if (tagName.includes('STATUS_APPLIED') || tagName.includes('STATUS_ADD')) actionPrefix = '🔴 Thêm Trạng thái';
                else if (tagName.includes('STATUS_CURED') || tagName.includes('STATUS_EXPIRED')) actionPrefix = '🟢 Xóa Trạng thái';
                else if (tagName.includes('STATUS_UPDATED')) actionPrefix = '🟡 Cập nhật Trạng thái';
                else if (tagName.includes('LORE_NPC') || tagName.includes('LORE_UPDATE_NPC')) actionPrefix = '👤 Cập nhật NPC';
                else if (tagName === 'NPC_RELATIONSHIP_SET') actionPrefix = '💞 Tình cảm chéo';
                else if (tagName.includes('RELATIONSHIP_SET')) actionPrefix = '💗 Cập nhật Tình cảm';
                else if (tagName.includes('NPC_MEMORY_ADD')) actionPrefix = '🧠 Thêm Ký ức';
                else if (tagName.includes('NPC_PLAN_UPDATE')) actionPrefix = '📋 Cập nhật Kế hoạch';
                else if (tagName.includes('NPC_CORE_MEMORY_ADD')) actionPrefix = '🩸 Thêm Ký ức Cốt lõi';
                else if (tagName.includes('LORE_LOCATION')) actionPrefix = '🌍 Địa Điểm';
                else if (tagName.includes('WORLD_EVENT')) actionPrefix = '📜 Sự Kiện';
                else if (tagName.includes('TITLE_ACQUIRED')) actionPrefix = '🏆 Nhận Danh hiệu';
                else if (tagName.includes('TITLE_UPDATED')) actionPrefix = '🌟 Nâng cấp Danh hiệu';
                else if (tagName.includes('NPC_STATE_UPDATE')) actionPrefix = '⚡ Trạng thái tâm lý';
                else if (tagName.includes('NPC_PERSONA_UPDATE')) actionPrefix = '🎭 Đổi Vỏ bọc';

                readableLogs.push(`- ${actionPrefix}: **${targetName}**`);
            });

            const displayLog = readableLogs.length > 0 ? readableLogs.join('\n') : rawText;
            // Chỉ push log và hiện Modal báo thành công nếu NGƯỜI CHƠI BẤM TAY
            if (!isBackground) {
            setStoryHistory(prev => [...prev, { 
                type: 'system', 
                content: `📡 Radar đã thu hồi và xử lý thành công:\n${displayLog}`, 
                id: crypto.randomUUID() 
            }]);
            
            setModalMessage({ show: true, title: "Radar Hoàn Tất", content: "Đã quét và xử lý thẻ lệnh thành công!", type: "success" });
        }
        }
    } catch (error) {
        console.warn("[Radar] Lỗi lần 1, thử lại sau 1s...", error.message);
        // (v49.0) Tự động retry 1 lần sau 1s trước khi báo lỗi cho người dùng
        await new Promise(resolve => setTimeout(resolve, 1000));
        try {
            await handleAuditMissingTags(selectedTargets, true); // retry silent
            if (!isBackground) {
                setModalMessage({ show: true, title: "Radar Hoàn Tất", content: "Đã quét và xử lý thẻ lệnh thành công (sau lần thử lại)!", type: "success" });
            }
        } catch (retryError) {
            console.error("Lỗi Radar (cả 2 lần):", retryError);
            if (!isBackground) {
                setModalMessage({ show: true, title: "❌ Đường Truyền Đứt Đoạn", content: "AI của Google không phản hồi hoặc bị ngắt kết nối giữa chừng. Vui lòng ấn Quét Bắt Buộc lại.", type: "error" });
            }
        }
    } finally {
        if (!isBackground) {
        setIsAuditing(false);
        setShowAuditModal(false);
        }
    }

};

  // --- (MỚI) TÍNH NĂNG TỰ ĐỘNG KHỞI TẠO BỐI CẢNH 1 CHẠM ---
  const handleAutoGenerateSetup = async (idea) => {
      setIsAutoGeneratingSetup(true);
      const prompt = `Ngươi là một Game Master chuyên thiết kế thế giới nhập vai phiêu lưu.
Người chơi vừa đưa ra một ý tưởng gốc gọn lỏn như sau: "${idea}"

Nhiệm vụ của ngươi là từ ý tưởng trên, khai triển nó thành một hệ thống bối cảnh hoàn chỉnh, sâu sắc, có tính liên kết chặt chẽ.
BẮT BUỘC TRẢ VỀ CHUỖI JSON THEO ĐÚNG CẤU TRÚC SAU (Không Markdown, Không giải thích):
{
  "theme": "Thể loại ngắn gọn (VD: Cyberpunk, Tu Tiên, Sci-fi...)",
  "setting": "Tên và mô tả ngắn gọn bối cảnh thế giới",
  "characterName": "Tên nhân vật chính thật ngầu",
  "characterGender": "Nam, Nữ, hoặc Khác",
  "customCharacterPersonality": "Mô tả tính cách chi tiết (khoảng 2 câu)",
  "characterBackstory": "Tiểu sử và quá khứ của nhân vật (khoảng 3 câu)",
  "characterGoal": "Mục tiêu cháy bỏng nhất hiện tại",
  "preferredInitialSkill": "Tên 1 kỹ năng hoặc dị năng khởi đầu",
  "coreRules": [
    "Luật lệ cốt lõi số 1 của thế giới này",
    "Luật lệ cốt lõi số 2 của thế giới này"
  ],
  "initialWorldElements": [
    { "type": "NPC", "name": "Tên 1 nhân vật liên quan", "description": "Mô tả NPC này", "personality": "Tính cách NPC", "boundaries": "Vùng cấm đạo đức không thể xâm phạm", "goal": "Mục tiêu", "beliefs": "Niềm tin" },
    { "type": "LOCATION", "name": "Tên 1 địa danh khởi đầu", "description": "Mô tả địa danh", "personality": "", "boundaries": "", "goal": "", "beliefs": "" },
    { "type": "ITEM", "name": "Tên 1 bảo vật/vật phẩm quan trọng", "description": "Mô tả vật phẩm", "personality": "", "boundaries": "", "goal": "", "beliefs": "" }
  ]
}
LƯU Ý: Phải đẻ ra ít nhất 1 NPC, 1 Địa điểm, và 1 Vật phẩm trong mảng initialWorldElements.`;

      try {
          const generatedText = await fetchGenericGeminiText(prompt);
          if (generatedText) {
              const jsonStr = generatedText.replace(/```json/gi, '').replace(/```/g, '').trim();
              const parsedData = JSON.parse(jsonStr);
              
              // Mapping lại dữ liệu vào chuẩn gameSettings
              setGameSettings(prev => ({
                  ...prev,
                  theme: parsedData.theme || prev.theme,
                  setting: parsedData.setting || prev.setting,
                  characterName: parsedData.characterName || prev.characterName,
                  characterGender: parsedData.characterGender || 'Nam',
                  characterPersonality: 'Tùy chỉnh...', // Ép về tùy chỉnh để dùng custom
                  customCharacterPersonality: parsedData.customCharacterPersonality || '',
                  characterBackstory: parsedData.characterBackstory || '',
                  useCharacterGoal: true, // Tự động bật mục tiêu
                  characterGoal: parsedData.characterGoal || '',
                  preferredInitialSkill: parsedData.preferredInitialSkill || '',
                  narratorStyle: 'Mặc định (Tùy AI)',
                  coreRules: Array.isArray(parsedData.coreRules) 
                      ? parsedData.coreRules.map(rule => ({ id: crypto.randomUUID(), content: rule }))
                      : prev.coreRules,
                  initialWorldElements: Array.isArray(parsedData.initialWorldElements)
                      ? parsedData.initialWorldElements.map(el => ({
                          id: crypto.randomUUID(),
                          type: el.type === 'LOCATION' || el.type === 'ITEM' ? el.type : 'NPC',
                          name: el.name || '',
                          description: el.description || '',
                          personality: el.personality || '',
                          boundaries: el.boundaries || '',
                          goal: el.goal || '',
                          beliefs: el.beliefs || ''
                      }))
                      : prev.initialWorldElements
              }));
              setModalMessage({ show: true, title: "Ma Thuật Hoàn Tất!", content: "AI đã thiết kế xong toàn bộ thế giới dựa trên ý tưởng của bạn! Hãy rà soát lại các ô bên dưới trước khi Khởi tạo.", type: "success" });
          }
      } catch (error) {
          console.error("Lỗi Auto Generate Setup:", error);
          setModalMessage({ show: true, title: "Lỗi Ma Thuật", content: "AI không thể xử lý ý tưởng này hoặc định dạng bị lỗi. Vui lòng thử lại.", type: "error" });
      } finally {
          setIsAutoGeneratingSetup(false);
      }
  };
  // -------------------------------------------------------------

  const addMemory = useCallback((memoryContent, currentWorldKnowledge) => {
    if (!memoryContent || memoryContent.trim() === '') return;
    
    const autoPinRule = currentWorldKnowledge.find(rule => 
        rule.enabled && rule.content.toLowerCase().includes('tự động ghim các ký ức mới')
    );

    const newMemory = { 
        id: crypto.randomUUID(), 
        content: memoryContent, 
        pinned: !!autoPinRule, 
        timestamp: Date.now() 
    };

    setMemories(prevMemories => {
        // --- (v47 FIX TRÙNG KÝ ỨC) Kiểm tra trùng lặp trước khi thêm ---
        // So sánh chuẩn hóa: bỏ khoảng trắng thừa, lowercase
        const normalize = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
        const normalizedNew = normalize(memoryContent);
        const isDuplicate = prevMemories.some(m => normalize(m.content) === normalizedNew);
        if (isDuplicate) {
            console.warn('[addMemory] Bỏ qua ký ức trùng lặp:', memoryContent.substring(0, 80));
            return prevMemories; // Không thêm nếu đã tồn tại y hệt
        }
        // -------------------------------------------------------------------
        const updatedMemories = [newMemory, ...prevMemories];
        const MAX_UNPINNED_MEMORIES = 15; 
        const pinned = updatedMemories.filter(m => m.pinned);
        const unpinned = updatedMemories.filter(m => !m.pinned);
        const latestUnpinned = unpinned.slice(0, MAX_UNPINNED_MEMORIES);
        return [...pinned, ...latestUnpinned].sort((a, b) => b.timestamp - a.timestamp);
    });
  }, []);


  const togglePinMemory = (id) => {
      setMemories(mems => mems.map(mem => mem.id === id ? { ...mem, pinned: !mem.pinned } : mem).sort((a, b) => b.timestamp - a.timestamp));
  };
  
  const clearAllMemories = () => {
    setConfirmationModal({
        show: true,
        title: 'Xóa Tất Cả Ký Ức Tạm Thời?',
        content: 'Bạn có chắc muốn xóa tất cả ký ức tạm thời (không bao gồm ký ức đã ghim và Ký Ức Cốt Lõi) không? Hành động này không thể hoàn tác.',
        onConfirm: () => {
            setMemories(prevMems => prevMems.filter(m => m.pinned)); // Chỉ giữ lại các ký ức đã ghim
            setModalMessage({ show: true, title: "Hoàn tất", content: "Đã xóa tất cả ký ức tạm thời không được ghim.", type: "success" });
        },
        confirmText: "Xóa Tất Cả",
        cancelText: "Hủy"
    });
  };

  const deleteMemoryById = (memoryId) => {
    setMemories(prev => prev.filter(mem => mem.id !== memoryId));
    setModalMessage({ show: true, title: "Thành Công", content: "Đã xóa ký ức.", type: "success" });
  };

    const handleUpgradeMemory = (memoryId) => {
    const memoryToUpgrade = memories.find(m => m.id === memoryId);
    if (memoryToUpgrade) {
        setCoreMemories(prevCore => [...prevCore, { 
            ...memoryToUpgrade, 
            content: memoryToUpgrade.content,
            pinned: false 
        }]);

        setMemories(prevMems => prevMems.filter(m => m.id !== memoryId));
        setModalMessage({ show: true, title: "Thành Công", content: "Ký Ức Tạm Thời đã được nâng cấp thành Ký Ức Cốt Lõi.", type: "success" });
    }
  };
  
  const handleDeleteMemory = (memoryId) => {
      setConfirmationModal({
          show: true,
          title: 'Xóa Ký Ức?',
          content: 'Bạn có chắc muốn xóa vĩnh viễn ký ức này không? Hành động này không thể hoàn tác.',
          onConfirm: () => deleteMemoryById(memoryId),
          confirmText: "Xóa Vĩnh Viễn",
          cancelText: "Hủy"
      });
  };

  // --- [BƯỚC 1] VÁ LỖ HỔNG HÀM XÓA SỰ KIỆN ---
  const handleDeleteWorldEvent = (eventId) => {
      setConfirmationModal({
          show: true,
          title: 'Xóa Biến Động?',
          content: 'Bạn có chắc muốn xóa ghi chép về biến động thế giới này không?',
          onConfirm: () => {
              dispatchKnowledge({ type: 'DELETE_WORLD_EVENT', payload: eventId });
              setModalMessage({ show: true, title: "Thành Công", content: "Đã xóa ghi chép sự kiện.", type: "success" });
          },
          confirmText: "Xóa",
          cancelText: "Hủy"
      });
  };
  // ------------------------------------------

  // (MỚI) Nhóm Hàm Can thiệp Bộ nhớ Thủ công
  const handleAddManualMemory = useCallback((content) => {
      if (!content || !content.trim()) return;
      addMemory(content.trim(), knowledgeBase.worldKnowledge);
      setModalMessage({ show: true, title: "Thành công", content: "Đã thêm ký ức thủ công thành công.", type: "success" });
  }, [addMemory, knowledgeBase.worldKnowledge]);

  const handleEditMemory = useCallback((id, newContent) => {
      if (!newContent || !newContent.trim()) return;
      setMemories(prev => prev.map(m => m.id === id ? { ...m, content: newContent.trim() } : m));
  }, []);

  const handleSummarizeUnpinnedMemories = useCallback(async () => {
      const unpinnedMemories = memories.filter(m => !m.pinned);
      if (unpinnedMemories.length < 2) {
          setModalMessage({ show: true, title: "Chưa cần thiết", content: "Cần ít nhất 2 ký ức chưa ghim để thực hiện tóm tắt.", type: "info" });
          return;
      }

      setIsSummarizingMemories(true);
      const textToSummarize = unpinnedMemories.map(m => `- ${m.content}`).join('\n');
      const prompt = `--- YÊU CẦU DỌN DẸP BỘ NHỚ ---
Dưới đây là một danh sách các ký ức ngắn hạn rời rạc của trò chơi:
${textToSummarize}

Nhiệm vụ của ngươi: Tóm tắt tất cả các sự kiện trên thành MỘT ĐOẠN VĂN DUY NHẤT (1-3 câu dài, mạch lạc).
- BẮT BUỘC giữ lại: Tên nhân vật, sự kiện chính, vật phẩm lấy được, kết quả trận chiến.
- Bỏ đi: Các mô tả thừa thãi, cảm xúc lặp lại.
- Dùng tiếng Việt. Chỉ trả về kết quả tóm tắt, không giải thích.`;

      const summaryResult = await fetchGenericGeminiText(prompt);
      
      if (summaryResult) {
          setMemories(prev => {
              const pinnedMemories = prev.filter(m => m.pinned); // Giữ lại đồ đã ghim
              const newSummaryMemory = {
                  id: crypto.randomUUID(),
                  content: `(Tóm tắt sự kiện trước): ${summaryResult.replace(/\*/g, '').trim()}`,
                  pinned: false,
                  timestamp: Date.now()
              };
              // Nối cái mới nhất lên đầu, tiếp theo là đống ghim
              return [newSummaryMemory, ...pinnedMemories];
          });
          setModalMessage({ show: true, title: "Hoàn Tất", content: `Đã tóm tắt ${unpinnedMemories.length} ký ức cũ thành 1 ký ức mới gọn gàng!`, type: "success" });
      } else {
          setModalMessage({ show: true, title: "Lỗi AI", content: "AI không phản hồi hoặc bị lỗi khi tóm tắt. Vui lòng thử lại.", type: "error" });
      }
      setIsSummarizingMemories(false);
  }, [memories, fetchGenericGeminiText]);
  
  // --- (MỚI V18.8.0) HÀM TÓM TẮT THẾ GIỚI TIẾP DIỄN THỦ CÔNG ---
  const handleSummarizeWorldEvents = useCallback(async () => {
      const events = knowledgeBase.worldEvents || [];
      if (events.length < 2) {
          setModalMessage({ show: true, title: "Chưa cần thiết", content: "Cần ít nhất 2 sự kiện thế giới rải rác để đúc kết thành Biên niên sử.", type: "info" });
          return;
      }

      setIsSummarizingWorld(true);
      const textToSummarize = events.map(e => `- [${e.event_name}]: ${e.outcome || e.status}`).join('\n');
      
      const prompt = `--- YÊU CẦU ĐÚC KẾT BIÊN NIÊN SỬ (LIVING WORLD) ---
Dưới đây là danh sách các sự kiện rải rác đã xảy ra trên thế giới trong game (bên ngoài tầm quan sát của nhân vật chính):
${textToSummarize}

Nhiệm vụ của ngươi: Gom nhóm, kết nối và tóm tắt TẤT CẢ các sự kiện trên thành MỘT (hoặc Hai) dòng Lịch sử duy nhất để tiết kiệm bộ nhớ hệ thống.
- BẮT BUỘC thể hiện tính Thời gian/Biên niên sử (VD: Cuối năm đó, Bang A bị diệt; Gần đây, thế lực B quật khởi...).
- Dùng tiếng Việt. Văn phong như một sử gia.

TRẢ VỀ ĐÚNG ĐỊNH DẠNG JSON MẢNG (Array) CÁC SỰ KIỆN SAU KHI ĐÃ TÓM TẮT. Ví dụ:
[
  {
    "event_name": "Biên niên sử: Giai đoạn biến động",
    "outcome": "Đầu thu, Độc Xà Bang và Mãnh Hổ Bang liên minh tiêu diệt Thanh Nha Bang, chia cắt địa bàn. Lực lượng triều đình bắt đầu để ý đến vùng đất này."
  }
]
`;

      const summaryResult = await fetchGenericGeminiText(prompt);
      
      if (summaryResult) {
          try {
              const jsonStr = summaryResult.replace(/```json/gi, '').replace(/```/g, '').trim();
              const parsedArray = JSON.parse(jsonStr);
              
              if (Array.isArray(parsedArray) && parsedArray.length > 0) {
                  const newEvents = parsedArray.map(e => ({
                      id: crypto.randomUUID(),
                      event_name: e.event_name || 'Biên niên sử',
                      status: 'Resolved',
                      outcome: e.outcome || e.description || e.status
                  }));
                  
                  dispatchKnowledge({ type: 'SUMMARIZE_WORLD_EVENTS', payload: newEvents });
                  setModalMessage({ show: true, title: "Đúc Kết Thành Công", content: `Đã gom ${events.length} sự kiện vụn vặt thành Biên Niên Sử thế giới!`, type: "success" });
              } else {
                  throw new Error("Invalid format");
              }
          } catch (error) {
               console.error("Lỗi parse JSON Tóm tắt Thế giới:", error);
               setModalMessage({ show: true, title: "Lỗi Định Dạng", content: "AI đã trả về sai định dạng. Vui lòng ấn thử lại.", type: "error" });
          }
      } else {
          setModalMessage({ show: true, title: "Lỗi AI", content: "AI không phản hồi hoặc bị lỗi khi đúc kết. Vui lòng thử lại.", type: "error" });
      }
      setIsSummarizingWorld(false);
  }, [knowledgeBase.worldEvents, fetchGenericGeminiText]);

  // (SỬA ĐỔI GIAI ĐOẠN 2) - Nhận toàn bộ knowledgeBase thay vì chỉ worldKnowledge để nắn tên NPC
  const parseGeminiResponseAndUpdateState = useCallback(async (storyContentRaw, currentKnowledgeBase, dispatch) => {
    
    // --- (MỚI V11.11.0) TIỀN XỬ LÝ CHUỖI: Bẻ thẳng mọi dấu câu dị dạng của AI ---
    // Khắc phục triệt để lỗi Regex bị gãy do AI dùng ngoặc kép cong hoặc dấu hai chấm to
    const newNpcNames = []; // (v33) Track NPC mới được tạo trong lượt này để auto-fill
    let storyContent = storyContentRaw
        .replace(/[\u201C\u201D]/g, '"')   // Ngoặc kép cong -> thẳng
        .replace(/[\u2018\u2019]/g, "'")   // Ngoặc đơn cong -> thẳng
        .replace(/：/g, ':')               // Hai chấm to (Full-width) -> chuẩn
        .replace(/\u3000/g, ' ')           // (FIX BUG DẤU CÁCH V12.11) Ép dấu cách Khổng lồ (Full-width) của truyện Tàu thành dấu cách thường
        .replace(/ {2,}/g, ' ');           // Dọn rác: Nếu AI lỡ gõ 2-3 dấu cách liên tiếp, bóp lại thành 1
    // ----------------------------------------------------------------------------

    // --- [BƯỚC 2] MÁY HÚT BĂNG HÌNH TỰ ĐỘNG (Trị bệnh Não Cá Vàng) ---
    // Quét và tự động nạp Băng hình vào Thế giới tiếp diễn mà không cần AI xuất thẻ
    if (!/\[\s*INTERLUDE/i.test(storyContent)) {
        const safeFallbackRegex = /(?:\n\s*)(["'*]*)(Trong khi đó|Cùng lúc đó|Ở một nơi khác|Tại một nơi khác|Mặt khác|(?:Tại|Ở)[^\n]+?\.\.\.)(["'*]*)(?:,\s*|\s+|-|\n)([\s\S]*?)(?=\n\s*(?:["'*]*)(?:Trong khi đó|Cùng lúc đó|Ở một|Tại|Ở|Sáng|Trưa|Chiều|Tối|Ngày|Đêm|Hôm|Đến|\*\*\*)|(?:\n\s*\d+\.)|\n\s*--- LỰA CHỌN ---|\n\s*\n|$)/gi;
        
        storyContent = storyContent.replace(safeFallbackRegex, (match, openQuote, trigger, closeQuote, content) => {
            let autoType = "Daily";
            const lowerContent = (trigger + " " + content).toLowerCase();
            
            if (/(đỏ mặt|rung động|khoái cảm|rên rỉ|nóng ran|nhạy cảm|mơn trớn|tương tư|nhớ nhung|kẹp chặt|hơi thở dồn dập)/i.test(lowerContent)) {
                autoType = "Romance";
            } else if (/(mạng xã hội|facebook|zalo|tin đồn|bàn tán|xôn xao|group|diễn đàn|bài viết|confession|bức ảnh|tin nhắn)/i.test(lowerContent)) {
                autoType = "Rumor";
            } else if (/(vụ án|sát nhân|chất kích thích|tội phạm|giết|máu|âm mưu|nguy hiểm|sát khí|cảnh sát)/i.test(lowerContent)) {
                autoType = "Danger";
            } else if (/(bí ẩn|manh mối|không rõ)/i.test(lowerContent)) {
                autoType = "Mystery";
            }

            return `\n\n[INTERLUDE: Type="${autoType}"]\n${openQuote}${trigger}${closeQuote}\n${content.trim()}\n[/INTERLUDE]\n\n`;
        });
    }

    // (FIX V15.8) ĐỒNG BỘ REGEX TUYỆT ĐỐI CHỐNG LỒNG GHÉP
    const extractInterludeRegex = /\[\s*INTERLUDE\s*(?:[:\s]*Type\s*=\s*["']?([^"'\]]+)["']?\s*)?\]([\s\S]*?)(?:\[\s*\/\s*INTERLUDE\s*\]|<\/\s*INTERLUDE\s*>|\n\s*\/?INTERLUDE\s*\]?|(?=\n\s*--- LỰA CHỌN)|(?=\n\s*\d+\.\s)|(?=\[\s*INTERLUDE)|$)/gi;
    let interludeMatch;
    while ((interludeMatch = extractInterludeRegex.exec(storyContent)) !== null) {
        const typeName = (interludeMatch[1] || 'Daily').trim();
        const rawContent = interludeMatch[2].trim();
        const cleanContent = processNarration(rawContent).replace(/\*/g, '').trim();

        if (!cleanContent) continue;

        const typeKey = typeName.toLowerCase();

        // Không tự động biến bất kỳ INTERLUDE nào thành world event.
        // Chỉ sử dụng WORLD_EVENT_UPDATE khi AI thật sự xuất rõ ràng thẻ này.
        // Điều này tránh tình huống "Đời thường"/"Tình cảm"/"Tin đồn" bị hiểu sai là sự kiện thế giới.
    }
    
    // ----------------------------------------------------------------------------

    // --- (ĐẠI PHẪU V14.5) THUẬT TOÁN NẮN XƯƠNG THÁC NƯỚC (WATERFALL NAMETAG ANCHORING) ---
    const normalizeNpcName = (aiProvidedName) => {
        if (!aiProvidedName) return "";
        const allNpcs = [...(currentKnowledgeBase.npcs || []), ...(currentKnowledgeBase.companions || [])];
        const rawTarget = aiProvidedName.trim();
        const targetLower = rawTarget.toLowerCase();
        const targetNoAccent = removeVietnameseAccents(targetLower); // Bóc dấu để so sánh

        // TẦNG 1: QUYỀN NĂNG TỪ ĐIỂN (Encyclopedia RAG)
        if (currentKnowledgeBase.encyclopedia && currentKnowledgeBase.encyclopedia.length > 0) {
            for (const entry of currentKnowledgeBase.encyclopedia) {
                if (!entry.keys) continue;
                const keysArray = entry.keys.split(',').map(k => k.trim());
                if (keysArray.some(k => removeVietnameseAccents(k.toLowerCase()) === targetNoAccent)) {
                    return keysArray[0];
                }
            }
        }

        // TẦNG 2: KHỚP CHÍNH XÁC 100% TRONG DATABASE GAME
        const exactMatch = allNpcs.find(n => removeVietnameseAccents(n.Name.toLowerCase()) === targetNoAccent);
        if (exactMatch) return exactMatch.Name;

        // TẦNG 3: MÁY CẠO RÁC (Pronoun Stripper) & KHỚP CHÉO (Fuzzy Match)
        // (FIX V17.3.3) Bổ sung hàng loạt nghề nghiệp hiện đại và sắp xếp theo độ dài để cạo chuẩn xác
        let prefixes = ['bác sĩ', 'bác sỹ', 'y tá', 'giáo sư', 'tiến sĩ', 'thạc sĩ', 'thầy giáo', 'cô giáo', 'hiệu trưởng', 'giám đốc', 'chủ tịch', 'tổng giám đốc', 'thư ký', 'trợ lý', 'ông', 'bà', 'chú', 'bác', 'anh', 'chị', 'cô', 'cậu', 'thằng', 'con', 'lão', 'tiểu', 'đại', 'quản gia', 'thầy', 'sếp', 'đội trưởng', 'cảnh sát'];
        prefixes.sort((a, b) => b.length - a.length);
        
        let suffixes = ['thiếu gia', 'đại ca', 'đại tỷ', 'tiểu thư', 'phu nhân', 'đại nhân', 'tiên sinh', 'công tử', 'sư huynh', 'sư tỷ', 'sư muội', 'sư đệ', 'trưởng lão', 'tiền bối', 'huynh', 'đệ', 'muội', 'tỷ', 'thúc', 'bá', 'tổng', 'sếp'];
        suffixes.sort((a, b) => b.length - a.length);
        
        const prefixRegex = new RegExp(`^(${prefixes.join('|')})\\s+`, 'i');
        const suffixRegex = new RegExp(`\\s+(${suffixes.join('|')})$`, 'i');

        let cleanedTarget = targetLower;
        let prevTarget;
        do {
            prevTarget = cleanedTarget;
            cleanedTarget = cleanedTarget.replace(prefixRegex, '').replace(suffixRegex, '').trim();
        } while (cleanedTarget !== prevTarget);

        if (!cleanedTarget) cleanedTarget = targetLower;
        const cleanedTargetNoAccent = removeVietnameseAccents(cleanedTarget);

        // Tìm tất cả NPC có khả năng khớp
        const potentialMatches = allNpcs.filter(n => {
            const dbNameNoAccent = removeVietnameseAccents(n.Name.toLowerCase());
            return dbNameNoAccent.includes(cleanedTargetNoAccent) || cleanedTargetNoAccent.includes(dbNameNoAccent);
        });

        if (potentialMatches.length > 0) {
            // (FIX CHÍ MẠNG V17.3.3) XỬ LÝ TRÙNG TÊN BẰNG NGỮ NGHĨA
            // VD: Cùng là "Thành" nhưng có "Ông Thành" (bố) và "Nguyễn Minh Thành" (Bác sĩ)
            if (potentialMatches.length > 1) {
                const strippedPrefixes = prefixes.filter(p => targetLower.includes(p));
                if (strippedPrefixes.length > 0) {
                    const semanticMatch = potentialMatches.find(n => {
                        const descNoAccent = removeVietnameseAccents((n.Description || '').toLowerCase());
                        return strippedPrefixes.some(p => descNoAccent.includes(removeVietnameseAccents(p)));
                    });
                    if (semanticMatch) return semanticMatch.Name;
                }
            }

            const inSceneMatch = potentialMatches.find(n => n.isInScene);
            if (inSceneMatch) return inSceneMatch.Name;
            
            return potentialMatches[0].Name;
        }

        // TẦNG 4 (FALLBACK): Nhân vật hoàn toàn mới
        return rawTarget; 
    };
    // --------------------------------------------------------

    // --- (ĐẠI PHẪU V14.6) THUẬT TOÁN NẮN XƯƠNG KỸ NĂNG (SKILL NORMALIZATION) ---
    const normalizeSkillName = (aiProvidedName) => {
        if (!aiProvidedName) return "";
        const currentSkills = currentKnowledgeBase.playerSkills || [];
        
        // Hàm làm sạch: Gọt bỏ các cụm "Kỹ năng", "Chiêu thức" ở đầu và các hậu tố "(Cấp 1)", "Sơ cấp" ở đuôi
        const cleanString = (str) => {
            let res = str;
            let prev;
            do {
                prev = res;
                res = res.replace(/(?:^\s*(?:Kỹ\s*năng|Chiêu\s*thức|Tuyệt\s*kỹ)\s+|\s*\(?\s*(?:Cấp|Level|Tier|Rank|Hạng|Bậc)\s*\d+\s*\)?|\s*[-:()]*\s*(?:Sơ\s*cấp|Trung\s*cấp|Cao\s*cấp|Đỉnh\s*phong|Viên\s*mãn|Đại\s*thành|Tiểu\s*thành)\s*\)?)/gi, '').trim();
            } while (res !== prev);
            return res;
        };

        const cleanTarget = cleanString(aiProvidedName).toLowerCase();

        // 1. Quét qua Từ Điển Bách Khoa trước tiên để chống đẻ chi nhánh
        if (currentKnowledgeBase.encyclopedia && currentKnowledgeBase.encyclopedia.length > 0) {
            for (const entry of currentKnowledgeBase.encyclopedia) {
                if (!entry.keys) continue;
                const keysArray = entry.keys.split(',').map(k => removeVietnameseAccents(cleanString(k.trim()).toLowerCase()));
                if (keysArray.includes(removeVietnameseAccents(cleanTarget))) {
                    return entry.keys.split(',')[0].trim(); // Trả về tên chuẩn
                }
            }
        }

        // 2. Dò tìm chính xác 100% trong Database (sau khi cạo rác)
         const exactMatch = currentSkills.find(s => {
             const dbNameClean = cleanString(s.Name || s.name || '').toLowerCase();
             return dbNameClean === cleanTarget;
         });
         if (exactMatch) return exactMatch.Name || exactMatch.name;

        // 3. Dò tìm bao hàm (Fuzzy Match) - Chỉ áp dụng nếu tên đủ dài để chống nhận diện nhầm
         if (cleanTarget.length > 3) {
             const fuzzyMatch = currentSkills.find(s => {
                 const dbNameClean = cleanString(s.Name || s.name || '').toLowerCase();
                 return dbNameClean.includes(cleanTarget) || cleanTarget.includes(dbNameClean);
             });
             if (fuzzyMatch) return fuzzyMatch.Name || fuzzyMatch.name;
         }

        // 4. Fallback: Nếu là kỹ năng mới toanh, trả về tên đã được cạo rác sạch sẽ
         return cleanString(aiProvidedName);
     };
    // --------------------------------------------------------

    let memoryTagFound = false;
    
    const findTagMatches = (text, tagName) => {
        const matches = [];
        // SỬA LỖI (V11.3.0): Regex tìm thẻ mở linh hoạt hơn, cho phép khoảng trắng (VD: [ MEMORY_ADD : ...)
        // SỬA LỖI (V15.3 - CHỐNG RÒ RỈ LỆNH): Ép Regex bao dung cả những lúc AI quên dấu hai chấm, dùng dấu bằng, hoặc khoảng cách.
        const safeTagName = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const startTagRegex = new RegExp(`\\[\\s*${safeTagName}\\b(?:\\s*[:=]|\\s+)?`, 'gi');
        
        let regexMatch;
        while ((regexMatch = startTagRegex.exec(text)) !== null) {
            const startTag = regexMatch[0]; // Chuỗi thực tế tìm được (VD: "[Npc_Memory_Add:")
            const foundIndex = regexMatch.index;
            
            let currentIndex = foundIndex + startTag.length;
            let depth = 1;
            let inQuote = null;
            
            while (currentIndex < text.length && depth > 0) {
                const char = text[currentIndex];
                const prevChar = text[currentIndex - 1];
                
                if (inQuote) {
                    if (char === inQuote && prevChar !== '\\') {
                        inQuote = null;
                    }
                } else {
                    if (char === '"' || char === "'" || char === '`') {
                        inQuote = char;
                    } else if (char === '“') { 
                        inQuote = '”';
                    } else if (char === '[') {
                        depth++;
                    } else if (char === ']') {
                        depth--;
                    }
                }
                currentIndex++;
            }
            
            if (depth === 0) {
                const fullMatch = text.substring(foundIndex, currentIndex);
                const content = text.substring(foundIndex + startTag.length, currentIndex - 1);
                matches.push({ fullMatch, content });
                // (FIX) Ép vòng lặp Regex nhảy cóc qua đoạn đã đọc xong, tránh treo máy
                startTagRegex.lastIndex = currentIndex;
            } else {
                startTagRegex.lastIndex = foundIndex + 1;
            }
        }
        return matches;
    };

    const tagNames = [
        'MEMORY_ADD', 'WORLD_EVENT_UPDATE', 'NPC_MEMORY_ADD',
        'LORE_NPC', 'LORE_UPDATE_NPC', 'LORE_UPDATE_NPC_IDENTITY', 'LORE_ITEM', 'LORE_LOCATION',
        'TITLE_ACQUIRED', 'TITLE_UPDATED', 'COMPANION_JOINED', 'ITEM_AQUIRED', 'ITEM_ACQUIRED', 'SKILL_LEARNED', 'SKILL_LEVEL_UP', 'RELATIONSHIP_SET', 'NPC_RELATIONSHIP_SET',
        'ITEM_CONSUMED', 'ITEM_UPDATED',
        'STATUS_APPLIED_SELF', 'STATUS_UPDATED_SELF', 'STATUS_CURED_SELF', 'STATUS_EXPIRED_SELF',
        'STATUS_APPLIED_NPC', 'STATUS_UPDATED_NPC', 'STATUS_CURED_NPC', 'STATUS_EXPIRED_NPC', 'NPC_STATUS_APPLIED', 'NPC_STATUS_CURED', 'NPC_STATUS_EXPIRED', 'NPC_STATUS_UPDATED',
        'STATUS_APPLIED', 'STATUS_ADD', 'STATUS_CURED', 'STATUS_EXPIRED', 'STATUS_UPDATED', // Bắt lỗi AI tự biên tự diễn viết thiếu _SELF
        'SKILL_FUSED', 'TIME_PASSES', 'TIME_ADVANCES', 'TIME_ELAPSED', 'TIME_PASSED', 'TIME_SKIP', 'TIME_JUMP', 'SCENE_HEADER', 'NPC_PLAN_UPDATE', 'NPC_CORE_MEMORY_ADD',
        'LORE_UPDATE', 'LORE_LOCATION_UPDATE', 'LOCATION_UPDATE', 'LORE_ITEM_UPDATE', 'TIME_UPDATE', 'TIME_SET', 'SET_TIME', 'UPDATE_TIME',
        'NPC_ENTERS_SCENE', 'NPC_LEAVES_SCENE', 'SCENE_CLEARED', 'REALM_ASCENSION', 'ENCYCLOPEDIA_ADD',
        'NPC_STATE_UPDATE', 'NPC_PERSONA_UPDATE', 'NPC_SKILL_LEARNED',
        'PLAYER_LORE_UPDATE'
    ];

    // (FIX 2.2) Đăng ký thẻ Danh hiệu, và map tạm COMPANION_JOINED vào npcs để nắn dòng
    const categoryMap = {
        LORE_NPC: 'npcs', LORE_ITEM: 'items', LORE_LOCATION: 'locations', ITEM_AQUIRED: 'inventory', ITEM_ACQUIRED: 'inventory',
        SKILL_LEARNED: 'playerSkills', ITEM_CONSUMED: 'inventory', ITEM_UPDATED: 'inventory',
        STATUS_APPLIED_SELF: 'playerStatus', STATUS_APPLIED: 'playerStatus', STATUS_ADD: 'playerStatus',
        SKILL_FUSED: 'playerSkills',
        TITLE_ACQUIRED: 'titles',
        COMPANION_JOINED: 'npcs'
    };
    
    const matchesToReplace = [];

    for (const tagName of tagNames) {
        const matches = findTagMatches(storyContent, tagName);
        
        for (const match of matches) {
            matchesToReplace.push(match.fullMatch);
            
            try {
                if (tagName === 'MEMORY_ADD') {
                    memoryTagFound = true;
                    let memoryContent = match.content.trim();
                    if ((memoryContent.startsWith('"') && memoryContent.endsWith('"')) || 
                        (memoryContent.startsWith("'") && memoryContent.endsWith("'"))) {
                        memoryContent = memoryContent.substring(1, memoryContent.length - 1);
                    }
                    
                    // --- (FIX CHÍ MẠNG) SỬA LỖI MẤT KÝ ỨC ---
                    // Sửa biến currentWorldKnowledge không tồn tại thành currentKnowledgeBase.worldKnowledge
                    // Thêm fallback mảng rỗng [] để tuyệt đối không bao giờ crash lệnh .find() nữa
                    const safeWorldKnowledge = currentKnowledgeBase.worldKnowledge || [];
                    addMemory(processNarration(memoryContent.trim()), safeWorldKnowledge);
                    // ----------------------------------------
                    
                    continue;
                }

                const parsedData = parseKeyValueString(match.content);

                // (MỚI V11.1.0) Helper truy xuất dữ liệu an toàn (Case-Insensitive)
                // Giúp code chạy đúng kể cả khi AI viết npc="Miu" thay vì NPC="Miu"
                const p = (key) => getNcProp(parsedData, key);

                Object.keys(parsedData).forEach(key => {
                    if (typeof parsedData[key] === 'string') {
                        parsedData[key] = processNarration(parsedData[key]);
                    }
                });

                // (FIX XƯNG HÔ): Chuẩn hóa biến xưng hô mới về biến cũ để tương thích với các component UI hiện tại
                if (parsedData['PlayerCallsNPC']) parsedData['XungHoPlayer'] = parsedData['PlayerCallsNPC'];
                if (parsedData['NPCCallsPlayer']) parsedData['XungHoNPC'] = parsedData['NPCCallsPlayer'];

                if (tagName === 'LORE_UPDATE_NPC_IDENTITY') {
                    if (p('OldName')?.trim() && p('NewName')?.trim()) dispatch({ type: 'UPDATE_NPC_IDENTITY', payload: { ...parsedData, OldName: normalizeNpcName(p('OldName')) } });
                } else if (tagName === 'NPC_STATE_UPDATE') {
                    const targetNpc = p('NPC') || p('Name');
                    // (FIX CHÍ MẠNG) Bao dung mọi kiểu gọi tên biến của AI (State, StateOfMind, Status...)
                    const stateContent = p('State') || p('StateOfMind') || p('Status') || p('Description');
                    if (targetNpc && stateContent) {
                        dispatch({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name: normalizeNpcName(targetNpc), Field: 'StateOfMind', NewValue: stateContent } });
                    }
                } else if (tagName === 'NPC_PERSONA_UPDATE') {
                    const targetNpc = p('NPC') || p('Name');
                    const personaContent = p('Persona') || p('NewPersona') || p('Description');
                    if (targetNpc && personaContent) {
                        dispatch({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name: normalizeNpcName(targetNpc), Field: 'Persona', NewValue: personaContent } });
                    }
                } else if (tagName === 'TITLE_UPDATED') {
                    const oldName = p('OldName') || p('Name');
                    if (oldName?.trim()) {
                        dispatch({ 
                            type: 'UPDATE_TITLE', 
                            payload: { 
                                OldName: oldName, 
                                NewName: p('NewName'), 
                                Scope: p('Scope') || p('Region'), 
                                Faction: p('Faction'), 
                                Tone: p('Tone'), 
                                Effect: p('Effect') || p('Description'), 
                                Description: p('Description') // (FIX) Hút đúng Description
                            } 
                        });
                    }
                } else if (tagName === 'STATUS_UPDATED_SELF' || tagName === 'STATUS_UPDATED') {
                    if (p('Name')) dispatch({ type: 'UPDATE_STATUS', payload: parsedData });
                } else if (tagName === 'STATUS_UPDATED_NPC') {
                    // (FIX CHÍ MẠNG) Cho phép AI dùng NPC hoặc NPCName đều được để chống rớt thẻ
                    const targetNpc = p('NPCName') || p('NPC');
                    if (targetNpc && p('Name')) dispatch({ type: 'UPDATE_NPC_STATUS', payload: { npcName: normalizeNpcName(targetNpc), updateStatus: parsedData } });
                } else if (tagName.includes('STATUS_CURED_SELF') || tagName.includes('STATUS_EXPIRED_SELF') || tagName === 'STATUS_CURED' || tagName === 'STATUS_EXPIRED') {
                    const statusName = p('Name');
                    if (statusName && statusName.trim() !== '') {
                        dispatch({ type: 'REMOVE_STATUS_BY_NAME', payload: { Name: statusName } });
                    }
                } else if (tagName.includes('STATUS_APPLIED_NPC') || tagName === 'NPC_STATUS_APPLIED') {
                    const tNpc = p('NPCName') || p('NPC') || p('Name');
                    const sName = p('StatusName') || p('Name');
                    if (tNpc?.trim() && sName?.trim()) {
                        let npcStatus = { 
                            id: crypto.randomUUID(), 
                            ...parsedData, 
                            name: sName, 
                            description: p('Description') || p('description') || '',
                            effects: p('Effects') || p('effects') || '',
                            source: p('Source') || p('source') || '',
                            type: p('Type') || p('type') || 'neutral',
                            NPCName: undefined, NPC: undefined 
                        };
                        if (!npcStatus.duration) npcStatus.duration = p('Duration') || p('duration') || "1 day";
                        npcStatus.duration = formatDurationDisplay(npcStatus.duration, p('unit'));
                        dispatch({ type: 'UPDATE_NPC_STATUS', payload: { npcName: normalizeNpcName(tNpc), status: npcStatus } });
                    }
                } else if (tagName.includes('STATUS_CURED_NPC') || tagName.includes('STATUS_EXPIRED_NPC') || tagName === 'NPC_STATUS_CURED' || tagName === 'NPC_STATUS_EXPIRED') {
                    const tNpc = p('NPCName') || p('NPC') || p('Name');
                    const sName = p('StatusName') || p('Name');
                    if (tNpc?.trim() && sName?.trim()) {
                        dispatch({ type: 'UPDATE_NPC_STATUS', payload: { npcName: normalizeNpcName(tNpc), removeStatusName: sName } });
                    }
                } else if (tagName === 'RELATIONSHIP_SET') {
                    if (p('NPC')?.trim() && p('Emotion') != null && String(p('Emotion')).trim() && p('Level') != null && String(p('Level')).trim()) {
                        // Nắn tên NPC trước khi set quan hệ
                        const normalizedName = normalizeNpcName(p('NPC'));
                        dispatch({ type: 'SET_RELATIONSHIP', payload: { ...parsedData, NPC: normalizedName }, characterName: gameSettings.characterName });
                    }
                } else if (tagName === 'NPC_RELATIONSHIP_SET') {
                    // (FIX BƯỚC 1 MẠNG LƯỚI): Xử lý riêng thẻ tình cảm chéo
                    if (p('SubjectNPC')?.trim() && p('TargetNPC')?.trim() && p('Emotion') != null && String(p('Emotion')).trim() && p('Level') != null && String(p('Level')).trim()) {
                        const normSubject = normalizeNpcName(p('SubjectNPC'));
                        const normTarget = normalizeNpcName(p('TargetNPC'));
                        dispatch({ type: 'SET_NPC_RELATIONSHIP', payload: { ...parsedData, SubjectNPC: normSubject, TargetNPC: normTarget } });
                    }
                } else if (tagName === 'NPC_SKILL_LEARNED') {
                    const targetNpc = p('NPC') || p('Name');
                    const skillName = p('SkillName') || p('Name');
                    if (targetNpc && skillName) {
                        const newSkill = {
                            id: crypto.randomUUID(), Name: normalizeSkillName(skillName),
                            Description: p('Description') || '', level: p('Level') || 'Sơ Cấp',
                            Type: p('Type') || 'Truyền thụ', Tier: p('Tier') || 'Sơ Cấp', Tags: []
                        };
                        dispatch({ type: 'UPDATE_NPC_SKILL', payload: { npcName: normalizeNpcName(targetNpc), skill: newSkill } });
                    }
                } else if (tagName === 'SKILL_LEVEL_UP') {
                    // (FIX V13.6 TỐI THƯỢNG) Bao dung cả tên Kỹ năng và tên Level do AI tự bịa
                    const skillName = p('Name') || p('skillName') || p('skill_name') || p('skill');
                    const newLevel = p('NewLevel') || p('Level') || p('new_level') || p('New_Level');
                    const newDesc = p('NewDescription') || p('Description');
                    if (skillName?.trim()) { // Bỏ yêu cầu bắt buộc phải có newLevel
                        // (FIX V14.6) Ép kỹ năng qua màng lọc nắn xương trước khi thăng cấp
                        const normalizedSkillName = normalizeSkillName(skillName);
                        // Nếu AI quên gửi NewLevel, truyền undefined để Reducer giữ nguyên cấp độ cũ 
                        dispatch({ type: 'LEVEL_UP_SKILL', payload: { ...parsedData, Name: normalizedSkillName, NewLevel: newLevel || undefined, NewDescription: newDesc } });
                    }
                } else if (tagName === 'WORLD_EVENT_UPDATE') {
                    if (p('event_name')) {
                        const normalizedWorldEvent = await normalizeWorldEventTag(parsedData);
                        dispatch({ type: 'UPDATE_WORLD_EVENT', payload: normalizedWorldEvent });
                    }
                } else if (tagName === 'NPC_MEMORY_ADD') {
                    // (FIX V14.8): Mở rộng vòng tay bao dung, bắt hết mọi kiểu tự chế biến của AI (NPC, Name, name...)
                    const memoryNpcName = p('NPC') || p('Name') || p('name') || p('npcName');
                    if (memoryNpcName && p('Memory')) {
                        dispatch({ type: 'ADD_NPC_MEMORY', payload: { npcName: normalizeNpcName(memoryNpcName), memory: p('Memory') } });
                    } 
                } else if (tagName === 'SCENE_HEADER') {
                    const timeStr = p('Time');
                    const dateStr = p('Date');
                    if (timeStr || dateStr) {
                        const newWorldTime = { ...currentKnowledgeBase.worldTime };
                        let skipTimeUpdate = false;

                        if (timeStr) {
                            const [h, m] = timeStr.split(':').map(Number);
                            if (!isNaN(h) && !isNaN(m)) {
                                const prevTotalMin = (newWorldTime.hour || 0) * 60 + (newWorldTime.minute || 0);
                                const newTotalMin  = h * 60 + m;
                                const diff = newTotalMin - prevTotalMin;

                                if (diff >= 0 && diff < 10) {
                                    // Nhảy < 10 phút: không cập nhật worldTime, không sửa số
                                    // Đánh dấu SCENE_HEADER này để xóa khỏi story (sẽ xử lý ở bước postprocess)
                                    skipTimeUpdate = true;
                                    console.warn(`[SCENE_HEADER] Bỏ qua nhảy quá ngắn: ${prevTotalMin}→${newTotalMin} (${diff} phút) — xóa thẻ khỏi story`);
                                } else {
                                    newWorldTime.hour   = h;
                                    newWorldTime.minute = m;
                                }
                            }
                        }

                        if (!skipTimeUpdate) {
                            if (dateStr) {
                                const dayMatch  = dateStr.match(/Ngày\s+(\d+)/i);
                                const monMatch  = dateStr.match(/Tháng\s+(\d+)/i);
                                const yearMatch = dateStr.match(/Năm\s+(\d+)/i);
                                if (dayMatch)  newWorldTime.day   = parseInt(dayMatch[1]);
                                if (monMatch)  newWorldTime.month = parseInt(monMatch[1]);
                                if (yearMatch) newWorldTime.year  = parseInt(yearMatch[1]);
                            }
                            dispatch({ type: 'SET_WORLD_TIME', payload: newWorldTime });
                        }
                    }
                } else if (tagName === 'TIME_PASSES' || tagName === 'TIME_ADVANCES' || tagName === 'TIME_ELAPSED' || tagName === 'TIME_PASSED' || tagName === 'TIME_SKIP' || tagName === 'TIME_JUMP') {
                        dispatch({ type: 'ADVANCE_TIME', payload: parsedData });
                } else if (tagName === 'NPC_PLAN_UPDATE') {
                        // (FIX V17.4.5) Bao dung lỗi AI: Cho phép dùng cả NPC/Name và NewPlan/Plan
                        const targetNpc = p('NPC') || p('Name');
                        const newPlanValue = p('NewPlan') || p('Plan');
                        if (targetNpc && newPlanValue) {
                            dispatch({ type: 'UPDATE_NPC_FIELD', payload: { name: normalizeNpcName(targetNpc), field: 'Plan', value: newPlanValue } });
                        }
                } else if (tagName === 'NPC_CORE_MEMORY_ADD') {
                        if (p('NPC') && p('Memory')) {
                            // (FIX V14.7): Bắt buộc nắn xương tên NPC trước khi thêm Ký ức cốt lõi
                            dispatch({ type: 'UPDATE_NPC_FIELD', payload: { name: normalizeNpcName(p('NPC')), field: 'coreMemories', value: p('Memory') } });
                        }
                } else if (tagName === 'LORE_UPDATE' || tagName === 'LORE_LOCATION_UPDATE' || tagName === 'LORE_ITEM_UPDATE') {
                        if (!p('Type')) {
                            if (tagName === 'LORE_LOCATION_UPDATE') parsedData.Type = 'LOCATION';
                            if (tagName === 'LORE_ITEM_UPDATE') parsedData.Type = 'ITEM';
                        }
                        if (p('Type') && p('Name') && p('Field') && p('NewValue')) {
                            // (FIX V14.7): Nếu đang update NPC, BẮT BUỘC phải nắn xương tên trước khi gửi về Database
                            if (parsedData.Type.toUpperCase() === 'NPC') {
                                parsedData.Name = normalizeNpcName(parsedData.Name);
                            }
                            dispatch({ type: 'LORE_UPDATE', payload: parsedData });
                        }
                } else if (tagName === 'NPC_ENTERS_SCENE' || tagName === 'NPC_ENTER_SCENE' || tagName === 'NPC_LEAVES_SCENE' || tagName === 'NPC_LEAVES_SCENE' || tagName === 'NPC_EXIT_SCENE' || tagName === 'NPC_EXITS_SCENE' || tagName === 'NPC_LEFT_SCENE') {
                    // (FIX V13.5) Bao dung mọi kiểu chế tên biến của AI + v28 hỗ trợ NPC_EXIT_SCENE
                    const npcName = p('Name') || p('name') || p('npcName') || p('NPC');
                    if (npcName) {
                        // (FIX GIAI ĐOẠN 2) Nắn xương từng tên một nếu AI phẩy nhiều người
                        const normalizedNames = npcName.split(',').map(n => normalizeNpcName(n)).join(', ');
                        // Map các biến thể tên về dispatch type chuẩn
                        const isLeave = tagName === 'NPC_LEAVES_SCENE' || tagName === 'NPC_EXIT_SCENE' || tagName === 'NPC_EXITS_SCENE' || tagName === 'NPC_LEFT_SCENE';
                        const dispatchType = isLeave ? 'NPC_LEAVES_SCENE' : 'NPC_ENTERS_SCENE';
                        dispatch({ type: dispatchType, payload: { ...parsedData, Name: normalizedNames } });
                    }
                } else if (tagName === 'SCENE_CLEARED') {
                    dispatch({ type: 'SCENE_CLEARED' });
                } else if (tagName === 'REALM_ASCENSION') {
                    dispatch({ type: 'REALM_ASCENSION' });
                } else if (tagName === 'ENCYCLOPEDIA_ADD') {
                    if (p('Keyword') && p('Content')) {
                        dispatch({ type: 'AUTO_ADD_ENCYCLOPEDIA', payload: { Keyword: p('Keyword'), Content: p('Content') } });
                    }
                } else if (tagName === 'PLAYER_LORE_UPDATE') {
                    const field = p('Field');
                    const newValue = p('NewValue');
                    if (field && newValue) {
                        setGameSettings(prev => {
                            const lowerField = field.toLowerCase();
                            if (lowerField === 'backstory' || lowerField === 'description') return { ...prev, characterBackstory: newValue };
                            if (lowerField === 'goal') return { ...prev, characterGoal: newValue };
                            if (lowerField === 'name') return { ...prev, characterName: newValue };
                            if (lowerField === 'personality' || lowerField === 'trueego') return { ...prev, customCharacterPersonality: newValue, characterPersonality: 'Tùy chỉnh...' };
                            return prev;
                        });
                    }
                } else if (tagName === 'SKILL_FUSED') { 
                    if (p('Name') && p('Consumed')) {
                        const newSkill = {
                            id: crypto.randomUUID(), Name: p('Name'),
                            Description: p('Description') || '', level: p('Level') || 'N/A',
                            Type: p('Type') || 'Dung Hợp', Tier: p('Tier') || 'Đỉnh Cấp',
                            Tags: p('Tags') ? p('Tags').split(',').map(t => t.trim()) : [],
                        };
                        const consumedNames = p('Consumed').split(',').map(name => name.trim());
                        dispatch({ type: 'FUSE_SKILL', payload: { newSkill, consumedNames } });
                    }
                } else {
                    const categoryKey = categoryMap[tagName];
                    if (categoryKey) {
                        const primaryKey = p('Name') || p('name') || p('title');
                        if (primaryKey && primaryKey.trim() !== '') {
                            let itemWithId = { id: crypto.randomUUID(), ...parsedData }; 
                            
                            // --- BỘ NẮN XƯƠNG TOÀN NĂNG CHO MỌI LORE (SKILL, ITEM, LOCATION) ---
                            // Đảm bảo UI luôn đọc được dữ liệu dù AI viết hoa hay viết thường
                            itemWithId.Name = primaryKey;
                            itemWithId.name = primaryKey;
                            itemWithId.title = primaryKey;
                            itemWithId.Description = p('Description') || '';
                            itemWithId.description = itemWithId.Description;
                            if (p('Type')) itemWithId.Type = p('Type');
                            // ------------------------------------------------------------------

                            // Áp dụng chuẩn hóa tên cho danh mục NPCs (Kể cả gọi nhầm thẻ COMPANION_JOINED)
                            if (categoryKey === 'npcs') {
                                const standardizedName = normalizeNpcName(itemWithId.name);
                                itemWithId.name = standardizedName;
                                itemWithId.Name = standardizedName;
                                // (v33) Track NPC mới để auto-fill sau lượt
                                const isExistingNpc = (currentKnowledgeBase.npcs || []).some(
                                    n => n.Name.toLowerCase() === standardizedName.toLowerCase()
                                );
                                if (!isExistingNpc && tagName === 'LORE_NPC') {
                                    newNpcNames.push(standardizedName);
                                }
                            }

                            // (FIX 1.1) Nắn dòng: Nếu AI gọi COMPANION_JOINED, ép nó thành NPC có mặt trong cảnh
                            if (tagName === 'COMPANION_JOINED') {
                                itemWithId.isInScene = true;
                                dispatch({ type: 'ADD_OR_UPDATE_LORE', payload: { category: 'npcs', data: itemWithId } });
                            } else if (categoryKey === 'playerStatus') {
                                // (FIX CHÍ MẠNG) Chống thẻ STATUS_APPLIED bay nhầm vào Main nếu AI ghi NPC="Tên"
                                const checkNpc = p('NPC') || p('NPCName');
                                if (checkNpc) {
            let npcStatus = { 
                id: crypto.randomUUID(), 
                ...itemWithId, 
                name: itemWithId.Name || itemWithId.name, 
                description: p('Description') || p('description') || '',
                effects: p('Effects') || p('effects') || '',
                source: p('Source') || p('source') || '',
                type: p('Type') || p('type') || 'neutral',
                NPCName: undefined, NPC: undefined 
            };
            if (!npcStatus.duration) npcStatus.duration = p('Duration') || p('duration') || "1 day";
                                    npcStatus.duration = formatDurationDisplay(npcStatus.duration, p('unit'));
                                    dispatch({ type: 'UPDATE_NPC_STATUS', payload: { npcName: normalizeNpcName(checkNpc), status: npcStatus } });
                                } else {
                                    if (!itemWithId.duration) itemWithId.duration = "1 day"; 
                                    itemWithId.duration = formatDurationDisplay(itemWithId.duration, p('unit'));
                                    dispatch({ type: 'ADD_STATUS', payload: itemWithId });
                                }
                            } else if (categoryKey === 'titles') {
                                // --- (MỚI V17.6.1) BỘ LỌC BẢO VỆ DANH HIỆU MC ---
                                const checkNpc = p('NPC') || p('NPCName');
                                if (checkNpc && checkNpc.toLowerCase() !== gameSettings.characterName.toLowerCase()) {
                                    // Nếu AI lỡ gán Danh hiệu cho NPC, tự động bẻ lái sang cập nhật mô tả NPC đó
                                    const npcNameNorm = normalizeNpcName(checkNpc);
                                    const titleInfo = `${p('Name') || p('name')} (${p('Scope') || 'Chung'})`;
                                    dispatch({ 
                                        type: 'LORE_UPDATE', 
                                        payload: { 
                                            Type: 'NPC', 
                                            Name: npcNameNorm, 
                                            Field: 'Description', 
                                            NewValue: `[Danh Hiệu]: ${titleInfo}. ${p('Description') || ''}` 
                                        } 
                                    });
                                    console.warn(`[VÁ LỖI]: Đã chặn AI gán danh hiệu ${titleInfo} cho Main và chuyển sang NPC ${npcNameNorm}.`);
                                } else {
                                    // Nếu thực sự là của Main (Player)
                                    itemWithId.Scope = p('Scope') || p('Region') || 'Chung';
                                    itemWithId.Faction = p('Faction') || 'Tất cả';
                                    itemWithId.Tone = p('Tone') || 'Trung lập';
                                    itemWithId.Effect = p('Effect') || p('Description') || 'Chưa có tác dụng cụ thể.';
                                    dispatch({ type: 'ADD_OR_UPDATE_LORE', payload: { category: categoryKey, data: itemWithId } });
                                }   
                            } else if (categoryKey === 'playerSkills') {
                                // (FIX V14.6) Nắn tên kỹ năng để tránh bị clone rác
                                const normalizedSkillName = normalizeSkillName(itemWithId.name);
                                itemWithId.Name = normalizedSkillName;
                                itemWithId.name = normalizedSkillName;
                                itemWithId.title = normalizedSkillName;
                                
                                // (FIX V18.0.11) Lấy chuẩn xác Nấc đầu tiên do người chơi thiết lập làm Mặc định!
                                const defaultLevel = gameSettings.skillMasteryLevels ? gameSettings.skillMasteryLevels.split('->')[0].trim() : 'Mới Tập';
                                itemWithId.level = p('Level') || defaultLevel;
                                itemWithId.Tier = p('Tier') || 'Cơ Bản';
                                itemWithId.Tags = p('Tags') ? p('Tags').split(',').map(t => t.trim().toLowerCase()) : [];
                                
                                // Nếu AI dùng SKILL_LEARNED nhưng kỹ năng đã tồn tại -> Bẻ lái thành LEVEL_UP_SKILL
                                const existingSkill = (currentKnowledgeBase.playerSkills || []).find(s => s.Name === normalizedSkillName);
                                if (existingSkill) {
                                    dispatch({ type: 'LEVEL_UP_SKILL', payload: { Name: normalizedSkillName, NewLevel: itemWithId.level, NewDescription: itemWithId.Description } });
                                } else {
                                    dispatch({ type: 'ADD_OR_UPDATE_LORE', payload: { category: categoryKey, data: itemWithId } });
                                }
                            } else if (tagName === 'ITEM_CONSUMED') {
                                dispatch({ type: 'CONSUME_ITEM', payload: itemWithId });
                            } else if (tagName === 'ITEM_UPDATED') {
                                if (p('Uses') !== undefined) itemWithId.Uses = p('Uses');
                                dispatch({ type: 'UPDATE_ITEM', payload: itemWithId });
                            } else if (categoryKey === 'inventory') {
                                if (p('Uses') !== undefined) itemWithId.Uses = p('Uses');
                                if (p('Equippable') !== undefined) itemWithId.Equippable = p('Equippable');
                                if (p('Consumable') !== undefined) itemWithId.Consumable = p('Consumable');
                                if (p('Usable') !== undefined) itemWithId.Usable = p('Usable');
                                dispatch({ type: 'ADD_OR_UPDATE_LORE', payload: { category: categoryKey, data: itemWithId } });
                            } else if (categoryKey === 'npcs' && itemWithId.Plan && typeof itemWithId.Plan === 'string') {
                                itemWithId.Plan = itemWithId.Plan.split(';')
                                    .map(text => text.trim()).filter(text => text.length > 0)
                                    .map(text => ({ text: text, completed: false }));
                                dispatch({ type: 'ADD_OR_UPDATE_LORE', payload: { category: categoryKey, data: itemWithId } });
                            } else {
                                dispatch({ type: 'ADD_OR_UPDATE_LORE', payload: { category: categoryKey, data: itemWithId } });
                            }
                        }
                    }
                }
            } catch (e) { console.error(`Error parsing ${tagName}:`, match.content, e); }
        }
    }
    
    let story = storyContent;
    matchesToReplace.forEach(matchStr => {
        // Giữ lại SCENE_HEADER trong story để formatStoryText render thành UI
        if (/\[\s*SCENE_HEADER/i.test(matchStr)) return;
        story = story.replace(matchStr, "");
    });

    // Lưới an toàn: xóa bất kỳ thẻ hệ thống nào còn sót (AI đôi khi viết tên tag khác kiểu, đặc biệt ITEM_ACQUIRED/AQUIRED)
    story = story.replace(/\[\s*(?:ITEM_AQUIRED|ITEM_ACQUIRED|ITEM_CONSUMED|ITEM_UPDATED|SKILL_LEARNED|SKILL_LEVEL_UP|MEMORY_ADD|NPC_MEMORY_ADD|STATUS_APPLIED[^_\]]*|STATUS_CURED[^_\]]*|STATUS_UPDATED[^_\]]*|STATUS_EXPIRED[^_\]]*|TITLE_ACQUIRED|TITLE_UPDATED|WORLD_EVENT_UPDATE|LORE_NPC|LORE_ITEM|LORE_LOCATION|LORE_UPDATE|LOCATION_UPDATE|TIME_PASSES|TIME_ADVANCES|TIME_ELAPSED|TIME_PASSED|TIME_SKIP|TIME_JUMP|NPC_PLAN_UPDATE|NPC_CORE_MEMORY_ADD|RELATIONSHIP_SET|NPC_RELATIONSHIP_SET|COMPANION_JOINED|ENCYCLOPEDIA_ADD|REALM_ASCENSION|NPC_STATE_UPDATE|NPC_ENTERS_SCENE|NPC_LEAVES_SCENE|NPC_EXIT_SCENE|NPC_ENTER_SCENE|NPC_LEFT_SCENE|NPC_EXITS_SCENE|SCENE_CLEARED|PLAYER_LORE_UPDATE)\b[^\]]*\]/gi, '');

    story = story.replace(/\|\|/g, '').trim();

    let parsedChoices = []; 
    

    
    // Xử lý nội dung truyện
    let finalStory = processNarration(story);
    
   
    const finalChoices = []; 

    // (v19.2) Loại bỏ SCENE_HEADER nếu nó là phần tử cuối cùng không có nội dung theo sau
    const trailingSceneHeader = /\n*\s*(\*?\[SCENE_HEADER[^\]]*\]\*?)\s*$/i;
    if (trailingSceneHeader.test(finalStory)) {
        finalStory = finalStory.replace(trailingSceneHeader, '');
    }

    // (v19.2 MỚI) Loại bỏ 2 SCENE_HEADER liên tiếp — giữ cái đầu, xóa cái sau nếu không có nội dung giữa chúng
    // Pattern: [SCENE_HEADER...] rồi chỉ có khoảng trắng/newline rồi [SCENE_HEADER...]
    const doubleSceneHeaderRegex = /(\[\s*SCENE_HEADER[^\]]*\])\s*\n*\s*(\[\s*SCENE_HEADER[^\]]*\])/gi;
    // Giữ cái đầu tiên, bỏ cái thứ hai (lặp cho đến khi hết double)
    while (doubleSceneHeaderRegex.test(finalStory)) {
        finalStory = finalStory.replace(doubleSceneHeaderRegex, '$1');
    }

    // (v19.3 MỚI) Xóa các SCENE_HEADER nhảy < 10 phút khỏi story để tránh tạo scene break không hợp lý
    // Nội dung truyện vẫn giữ nguyên, chỉ bỏ thẻ phân cảnh lỗi
    finalStory = finalStory.replace(/(\[\s*SCENE_HEADER[^\]]*Time\s*=\s*"(\d{1,2}):(\d{2})"[^\]]*\])/gi, (match, full, hStr, mStr, offset, str) => {
        // Tìm SCENE_HEADER trước đó trong story (nếu có) để so sánh thời gian
        const before = str.slice(0, offset);
        const prevHeaders = [...before.matchAll(/\[\s*SCENE_HEADER[^\]]*Time\s*=\s*"(\d{1,2}):(\d{2})"[^\]]*\]/gi)];
        if (prevHeaders.length === 0) return match; // Là thẻ đầu tiên, giữ lại
        const lastPrev = prevHeaders[prevHeaders.length - 1];
        const prevH = parseInt(lastPrev[1]), prevM = parseInt(lastPrev[2]);
        const curH = parseInt(hStr), curM = parseInt(mStr);
        const prevTotal = prevH * 60 + prevM;
        const curTotal  = curH  * 60 + curM;
        const diff = curTotal - prevTotal;
        if (diff >= 0 && diff < 10) {
            console.warn(`[postprocess] Xóa SCENE_HEADER nhảy ${diff} phút (${prevH}:${String(prevM).padStart(2,'0')}→${curH}:${String(curM).padStart(2,'0')}) khỏi story`);
            return ''; // Xóa thẻ, giữ nội dung xung quanh
        }
        return match;
    });
    // Dọn khoảng trắng thừa sau khi xóa
    finalStory = finalStory.replace(/\n{3,}/g, '\n\n').trim();

    // Loại bỏ các separator/placeholder do AI hoặc prompt để lại (ví dụ '---', '-----', hoặc dòng chỉ chứa gạch ngang)
    // Tránh để người chơi thấy "-----------" hoặc các dòng gạch ngang thừa trên UI.
    finalStory = finalStory.replace(/(^|\n)\s*-{3,}\s*(\n|$)/g, '\n').replace(/-{3,}/g, '').trim();

    // (v19.2 MỚI) Đảm bảo SCENE_HEADER ở đầu tiên (nếu AI quên, không thêm tự động — chỉ normalize vị trí)
    // Nếu có SCENE_HEADER nhưng không ở đầu → di chuyển lên đầu
    const sceneHeaderAnywhere = /^([\s\S]*?)(\[\s*SCENE_HEADER[^\]]*\])([\s\S]*)$/i;
    const alreadyAtStart = /^\s*\*?\[\s*SCENE_HEADER/i.test(finalStory);
    if (!alreadyAtStart && sceneHeaderAnywhere.test(finalStory)) {
        finalStory = finalStory.replace(sceneHeaderAnywhere, (_, before, header, after) => {
            return header + '\n' + (before + after).replace(/^\n+/, '');
        });
    }
    return { story: finalStory, choices: finalChoices, newNpcNames: newNpcNames };
}, [addMemory, gameSettings.characterName, fetchGenericGeminiText, ensureGeminiCache, renewGeminiCache]);

  // --- (MỚI GIAI ĐOẠN 3) BACKGROUND TASK: GỘP CHƯƠNG THÀNH QUYỂN ---
  const triggerVolumeSummary = async (chaptersToSummarize) => {
      console.log("Bắt đầu gộp 5 chương thành 1 Đại Sự Kiện (Quyển)...");
      
      // (FIX V17.4.6) Bơm lệnh ép AI chú ý vào tâm lý nhân vật
      const summarizationPrompt = `Dưới đây là tóm tắt của 5 chương truyện vừa qua trong một game nhập vai:\n${chaptersToSummarize.map(c => `- ${c.content}`).join('\n')}\n\nNhiệm vụ: Gộp tất cả lại thành MỘT tóm tắt ĐẠI SỰ KIỆN (Quyển/Arc) duy nhất. Viết 1 đoạn văn khoảng 3-4 câu, bao quát toàn bộ tiến trình, mục tiêu đã đạt được, biến cố lớn, VÀ ĐẶC BIỆT LÀ SỰ THAY ĐỔI TRONG BẢN CHẤT/TÂM LÝ CỦA CÁC NHÂN VẬT QUAN TRỌNG. Viết bằng tiếng Việt. Bắt đầu bằng "Đại Sự Kiện:".`;

      const effectiveApiKey = "";
      const payload = { contents: [{ role: "user", parts: [{ text: summarizationPrompt }] }], generationConfig: { temperature: 0.4 }, safetySettings: [ { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" }, { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" }, { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" }, { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" } ] }; // triggerVolumeSummary: gộp chương — cần trung thực với cốt truyện
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${effectiveApiKey}`;

      try {
          const response = await fetchWithRetry401(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, 20000);
          if (!response.ok) throw new Error("API Failed");
          const result = await response.json();
          if (result.candidates && result.candidates[0]?.content?.parts[0]?.text) {
              const summaryText = result.candidates[0].content.parts[0].text;
              const newVolume = {
                  id: crypto.randomUUID(),
                  content: summaryText.replace(/\*/g, ''), // Xóa markdown in đậm
                  turnNumber: chaptersToSummarize[chaptersToSummarize.length - 1].turnNumber,
                  type: 'volume'
              };

              setLongTermMemories(prev => {
                  // Xóa 5 chương cũ, thay bằng 1 Quyển mới
                  const chapterIdsToRemove = chaptersToSummarize.map(c => c.id);
                  const filtered = prev.filter(m => !chapterIdsToRemove.includes(m.id));
                  return [...filtered, newVolume];
              });
              console.log("Đã tạo Đại Sự Kiện mới:", newVolume);
          }
      } catch (e) {
          console.error("Lỗi gộp Quyển:", e);
      }
  };

  const summarizeRecentEvents = async (currentChatHistory, currentTurnNumber) => {
    // 10 lượt = 20 tin nhắn (1 user + 1 model mỗi lượt)
    const recentHistory = currentChatHistory.slice(-20); 
    if (recentHistory.length < 10) return;

    console.log("Bắt đầu tóm tắt chương ngầm...");

    // Moi từ điển ra để AI không tóm tắt sai tên
    const encContext = knowledgeBase.encyclopedia?.map(e => e.keys).join(' | ') || '';
 
    // (FIX V17.4.6) Ép AI tóm tắt cả "Chuyển biến tâm lý ngầm / Vỏ bọc"
    const summarizationPrompt = `Dưới đây là một đoạn hội thoại giữa người chơi (user) và quản trò AI (model). Dựa vào đó, hãy tóm tắt các diễn biến chính, các quyết định quan trọng VÀ NHỮNG CHUYỂN BIẾN TÂM LÝ NGẦM (Sự mâu thuẫn giữa vỏ bọc và bản ngã) của các nhân vật (NPC) thành 2-3 gạch đầu dòng ngắn gọn bằng tiếng Việt. Bắt đầu bằng "Trong chương vừa qua:".
     
    LƯU Ý ĐẶC BIỆT: Bối cảnh thế giới hiện tại là [${gameSettings.theme} - ${gameSettings.setting}]. KHI TÓM TẮT, TUYỆT ĐỐI PHẢI BẢO TOÀN LOGIC NÀY (Ví dụ: Nếu là đô thị đời thực, tuyệt đối không được thêm các từ khóa ma thuật, tu tiên hay Hệ thống vào tóm tắt).
    Tên chuẩn của các khái niệm trong thế giới này là: [${encContext}]. Hãy dùng đúng tên chuẩn khi tóm tắt!
    
    --- ĐOẠN HỘI THOẠI ---
    ${recentHistory.map(item => `${item.role}: ${item.parts[0].text}`).join('\n')}
    --- HẾT ---
    
    TÓM TẮT CỦA BẠN:`;

    const effectiveApiKey = "";
    const payload = { contents: [{ role: "user", parts: [{ text: summarizationPrompt }] }], generationConfig: { temperature: 0.4 }, safetySettings: [ { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" }, { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" }, { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" }, { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" } ] }; // summarizeRecentEvents: tóm tắt chương — trung thực, không thêm thắt
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${effectiveApiKey}`;

    try {
        const response = await fetchWithRetry401(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, 20000);
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Summarization API failed with status ${response.status}: ${errorText}`);
        }
        
        const result = await response.json();

        if (result.candidates && result.candidates[0]?.content?.parts[0]?.text) {
            const summaryText = result.candidates[0].content.parts[0].text;
            const newSummary = {
                id: crypto.randomUUID(),
                content: summaryText.replace(/\*/g, ''),
                turnNumber: currentTurnNumber,
                type: 'chapter' // Đánh dấu đây là cấp độ Chương
            };
            
            setLongTermMemories(prev => {
                const updated = [...prev, newSummary];
                // Kiểm tra xem đã đủ 5 Chương chưa, nếu đủ thì nổ trigger gộp Quyển
                const chapters = updated.filter(m => m.type === 'chapter' || !m.type);
                if (chapters.length >= 5) {
                    triggerVolumeSummary(chapters.slice(0, 5));
                }
                return updated;
            });
            console.log("Đã tạo Chương mới:", newSummary);
        }
    } catch (error) {
        console.error("Lỗi khi tóm tắt cốt truyện (sẽ bỏ qua):", error);
    }
  };
  // -------------------------------------------------------------

  // (FIX TỐI ƯU GIAI ĐOẠN 4) Đổi tham số nhận vào thành actionText thay vì nguyên cục prompt khổng lồ
  const callGeminiAPI = useCallback(async (actionText, isInitialCall = false, overrideKnowledgeBase = null, actionId = null, severityPromise = null) => {
    // Khóa Giao diện
    setIsLoading(true);

    try {
        // 1. TẠO LỊCH SỬ SIÊU NHẸ ĐỂ LƯU DATABASE (Chống tràn file save)
        const updatedChatHistory = [...chatHistoryForGemini];
        if (!isInitialCall) {
             // Chỉ lưu hành động thực tế của người chơi vào lịch sử để tiết kiệm token
             updatedChatHistory.push({ role: "user", parts: [{ text: `HÀNH ĐỘNG BẮT BUỘC PHẢI THỰC THI: "${actionText}"` }], id: actionId });
        } else {
             updatedChatHistory.push({ role: "user", parts: [{ text: "--- BẮT ĐẦU CÂU CHUYỆN ---" }], id: crypto.randomUUID() });
        }

        // --- CHUẨN BỊ LỊCH SỬ CHUNG ---
        const MAX_API_HISTORY = 16; // (v32) Giảm từ 24 → 16: longTermHistoryContent + prioritizedContext đã bù đắp đủ ngữ cảnh
        const apiChatHistory = chatHistoryForGemini.slice(-MAX_API_HISTORY);

        // --- (v40.0) CACHE: chỉ gemini-2.5-flash / gemini-2.5-pro hỗ trợ Context Caching
        // World Event Manager và analyzeActionSeverity dùng effectiveModel (GEMINI_MODEL_ID) trực tiếp, không qua cache
        const effectiveModelForCache = GEMINI_MODEL_ID;
        const cacheApiKey = "";
        const modelSupportsCaching = effectiveModelForCache.includes(GEMINI_MODEL_ID) || effectiveModelForCache.includes('gemini-2.5-flash') || effectiveModelForCache.includes('gemini-2.5-pro');
        let activeCacheName = null;
        if (modelSupportsCaching) {
          activeCacheName = await ensureGeminiCache(cacheApiKey, effectiveModelForCache);
          // Gia hạn nền nếu còn < 20 phút (tăng từ 15 để tránh hết hạn giữa lượt dài)
          if (activeCacheName && geminiCacheRef.current) {
            const remainMs = new Date(geminiCacheRef.current.expireTime).getTime() - Date.now();
            if (remainMs < 20 * 60 * 1000) {
              renewGeminiCache(activeCacheName, cacheApiKey);
            }
          }
        }

        // Helper: áp dụng cache vào payload
        // - Có cache: đính cachedContent, XÓA TOÀN BỘ systemInstruction (đã có trong cache)
        //   Ngoại lệ: nếu có phần động (worldDirectorContext, mệnh lệnh riêng của AI 1A)
        //   thì giữ lại phần đó, chỉ xóa phần đã có trong cache (các SYSTEM_PROMPT_* và SYSTEM_RULES)
        // - Không có cache: inject SYSTEM_RULES vào đầu systemInstruction của AI Writer/Auditor
        //   (AI 1A dùng SYSTEM_PROMPT_1A riêng, không cần inject thêm)
        const CACHED_IDENTIFIERS = [
          '--- (BẮT ĐẦU BỘ QUY TẮC META BOOTLOADER',  // SYSTEM_RULES
          'Ngươi là AI HỌA SĨ BỐI CẢNH',               // SYSTEM_PROMPT_1A
          'Ngươi là AI NHÀ VĂN',                        // SYSTEM_PROMPT_WRITER
          'Ngươi là AI KIỂM TOÁN — máy trích xuất',     // SYSTEM_PROMPT_AUDITOR
          'Ngươi là AI KIỂM TOÁN NỀN',                  // SYSTEM_PROMPT_RADAR
          '=== AI HỌA SĨ BỐI CẢNH (1A) ===',           // header trong STATIC_CACHE_CONTENT
          '=== AI NHÀ VĂN (WRITER) ===',
          '=== AI KIỂM TOÁN (AUDITOR) ===',
          '=== AI KIỂM TOÁN NỀN (RADAR) ===',
        ];
        const isCachedText = (txt) => CACHED_IDENTIFIERS.some(id => txt.includes(id));

        const applyCache = (payload) => {
          if (!activeCacheName) {
            // Không có cache → đảm bảo SYSTEM_RULES có mặt trong systemInstruction
            // AI Writer và Auditor dùng SYSTEM_PROMPT_* riêng, cần prepend SYSTEM_RULES
            const sysText = payload.systemInstruction?.parts?.[0]?.text || '';
            const alreadyHasRules = sysText.includes(SYSTEM_RULES.substring(0, 50));
            if (!alreadyHasRules && payload.systemInstruction?.parts) {
              return {
                ...payload,
                systemInstruction: {
                  parts: [{ text: SYSTEM_RULES }, ...payload.systemInstruction.parts]
                }
              };
            }
            return payload;
          }

          // Có cache → đính cachedContent, lọc bỏ các phần đã có trong cache
          const patched = { ...payload, cachedContent: activeCacheName };
          if (patched.systemInstruction?.parts) {
            const filtered = patched.systemInstruction.parts.filter(p => {
              const txt = p.text || '';
              return !isCachedText(txt);
            });
            if (filtered.length === 0) {
              delete patched.systemInstruction; // Toàn bộ đã trong cache → bỏ luôn
            } else {
              patched.systemInstruction = { parts: filtered }; // Chỉ giữ phần động
            }
          }
          return patched;
        };
        
        // Hàm Helper xử lý gọi API để tái sử dụng
        const executeApiCall = async (apiPayload) => {
            let res;
            const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_ID}:generateContent?key=`;
            const lastApiUrl = apiUrl;
            try {
                // (v49.0) Dùng fetchWithRetry401 thay vì fetchWithTimeout trực tiếp để tự động retry khi lỗi mạng/HTTP
                res = await fetchWithRetry401(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(apiPayload) }, 30000);
            } catch (e) {
                throw e;
            }
            if (!res || !res.ok) {
    let errorMessage = "Đã xảy ra lỗi kết nối mạng (Network Error).";
    
    if (res) {
        try {
            // Đọc phản hồi dạng chữ thô từ Gemini API
            const rawText = await res.text(); 
            
            try {
                // Thử ép kiểu sang JSON Object để bóc tách thông tin
                const errorJson = JSON.parse(rawText);
                
                // Gemini API lưu tin nhắn lỗi ở nhánh: error.message
                errorMessage = errorJson.error?.message || rawText;
            } catch (jsonErr) {
                // Nếu server trả về text thuần hoặc HTML (do Cloudflare chặn/sập)
                errorMessage = rawText || `Mã lỗi: ${res.status}`;
            }
        } catch (textErr) {
            errorMessage = `Không thể đọc dữ liệu lỗi từ Server. Mã HTTP: ${res.status}`;
        }
    }

    // Đặc trị lỗi 401 Unauthorized cho Gemini API
    if (res && res.status === 401) {
        throw new Error(`Lỗi 401 (Chìa khóa không hợp lệ): ${errorMessage}`);
    }
    
    // Bắt toàn bộ các lỗi HTTP khác (ví dụ: 429 do hết hạn mức, 500 sập server)
    throw new Error(`API failed (${res ? res.status : 'Mạng'}): ${errorMessage}`);
}
            
            const result = await res.json();
            if (result.promptFeedback && result.promptFeedback.blockReason) {
                throw new Error(`Nội dung đã bị chặn bởi bộ lọc an toàn của AI. Lý do: ${result.promptFeedback.blockReason}. Hãy thử một hành động khác.`);
            }
            // (SỬA LỖI v24) Guard chống "Cannot read properties of undefined (reading '0')"
            // Nếu candidates rỗng/undefined → đợi 1s rồi retry 1 lần
            if (!result.candidates || result.candidates.length === 0 || !result.candidates[0]?.content?.parts?.[0]?.text) {
                console.warn('[executeApiCall] Phản hồi AI thiếu candidates, đợi 1s rồi thử lại...');
                await new Promise(resolve => setTimeout(resolve, 1000));
                const retryRes = await fetchWithTimeout(lastApiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(apiPayload) }, 30000).catch(() => null);
                if (retryRes && retryRes.ok) {
                    const retryResult = await retryRes.json().catch(() => ({}));
                    const retryText = retryResult?.candidates?.[0]?.content?.parts?.[0]?.text;
                    if (retryText) return retryText;
                }
                const finishReason = result.candidates?.[0]?.finishReason;
                throw new Error(`Phản hồi từ AI không hợp lệ hoặc không chứa nội dung${finishReason ? ` (finishReason: ${finishReason})` : ''}.`);
            }
            return result.candidates[0].content.parts[0].text;
        };

        // Helper tính thứ chính xác (Date.UTC + getUTCDay, giống timeline UI)
        const getDayStrForAI = (wt) => {
            if (!wt || !wt.year || !wt.month || !wt.day) return '';
            const dayNames = ['Chủ Nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'];
            // Dùng setUTCFullYear để tránh JS hiểu year 1-99 thành 1901-1999
            const d = new Date(0);
            d.setUTCFullYear(wt.year, wt.month - 1, wt.day);
            return dayNames[d.getUTCDay()];
        };
        const wtNow = (overrideKnowledgeBase || knowledgeBase).worldTime;
        const currentDayName = getDayStrForAI(wtNow);
        const currentDateFull = wtNow ? `${currentDayName}, Ngày ${wtNow.day} Tháng ${wtNow.month} Năm ${wtNow.year}` : '';
        const currentTimeFull = wtNow ? `${String(wtNow.hour||0).padStart(2,'0')}:${String(wtNow.minute||0).padStart(2,'0')}` : '';

        let rawText = "";
        let historyText = ""; // Tách biệt: rawText = display (có scenery), historyText = lưu vào chatHistory (không có scenery → tránh AI đọc scenery 2 lần)

    // ==========================================
    // TRIPLE PIPELINE: 3 AI NỐI TIẾP
    // ==========================================

    // =========================================================================
    // BƯỚC 1: AI 1A — PHÁC HỌA BỐI CẢNH, DIỆN MẠO & PHÂN TÍCH PHẠM VI
    // =========================================================================
    setApiPhase(4);

    const systemRules1A = SYSTEM_PROMPT_1A + (worldDirectorContextRef.current ? `\n\n${worldDirectorContextRef.current}` : '') + `\n\n🔴 MỆNH LỆNH TỐI CAO AI 1A (BẮT BUỘC):
Nhiệm vụ của ngươi là phác họa toàn bộ "Bức tranh tĩnh" của phân cảnh này bằng ngũ quan, bao gồm:

1. KHÔNG GIAN: Phong cảnh, thời gian, địa điểm, thời tiết, ánh sáng, âm thanh nền.
2. DIỆN MẠO BẢN THÂN: Mô tả trạng thái bên ngoài của nhân vật chính (đang mặc gì, cầm vũ khí thế nào, thần sắc ra sao, có vết thương nào lộ ra không).
3. DIỆN MẠO NGƯỜI XUNG QUANH:
   - Liệt kê và mô tả CHI TIẾT từng NPC có mặt: ngoại hình, trang phục, khoảng cách, biểu cảm khuôn mặt, thái độ tĩnh.
   - ĐẶC BIỆT: Nếu nhân vật chính đang GẶP/NHÌN THẤY một người nào đó lần đầu hoặc đáng chú ý, hãy mô tả ngoại hình người đó RẤT KỸ: chiều cao, vóc dáng, màu tóc, màu mắt, làn da, đặc điểm nổi bật trên khuôn mặt, trang phục từ trên xuống dưới, mùi hương/khí chất toát ra. Không được bỏ sót chi tiết nào.

⚠️ LỆNH TỬ HÌNH:
- TUYỆT ĐỐI CẤM viết về diễn biến tiếp theo!
- CẤM cho nhân vật bắt đầu hành động, CẤM viết lời thoại, CẤM đưa ra lựa chọn.
- Kết quả trả về CHỈ là đoạn văn tả cảnh thuần túy TRƯỚC khi sự việc bắt đầu kích hoạt.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📌 SAU KHI VIẾT XONG ĐOẠN VĂN, hãy xuất thêm 4 dòng phân tích theo đúng định dạng sau (KHÔNG giải thích thêm):

[ACTION_SCOPE: "<Hành động này diễn ra trong bao lâu? Sự kiện nào là điểm dừng tự nhiên?>"]
[TONE: "<Cảm xúc/không khí chủ đạo phù hợp nhất cho cảnh này, 3-5 từ>"]
[NPCS_PRESENT: "<Tên hoặc mô tả ngắn các NPC đang có mặt, cách nhau dấu phẩy. Nếu không có: NONE>"]
[INTERACTABLES: "<Vật thể/chi tiết trong cảnh có thể liên quan đến hành động của người chơi, cách nhau dấu phẩy>"]

Ví dụ output 4 dòng cuối:
[ACTION_SCOPE: "Hành động tức thời. Điểm dừng: nhân vật vừa ngồi dậy khỏi giường, chưa rời khỏi phòng."]
[TONE: "nặng nề, u ám, mơ hồ bất an"]
[NPCS_PRESENT: "Mẹ đang đứng bếp, Em gái ngồi góc nhà"]
[INTERACTABLES: "bát nước trên bàn, vết máu khô trên tay áo, tiếng bước chân ngoài cửa"]`;

    // (v32) AI 1A dùng prompt nhỏ riêng — không cần SUFFIX_CHECKLIST, không cần history dài
    // Chỉ cần: thời gian, NPC trong scene, trạng thái nhân vật chính
    const prompt1A = constructPrompt1A(actionText, isInitialCall, overrideKnowledgeBase, currentDateFull, currentTimeFull);

    const payloadScenery = {
        systemInstruction: { parts: [{ text: systemRules1A }] },
        contents: [{ role: "user", parts: [{ text: prompt1A }] }], // (v32) AI 1A KHÔNG cần apiChatHistory — chỉ cần context hiện tại
        generationConfig: { temperature: 0.4 }, // AI 1A: họa sĩ bối cảnh — đủ sáng tạo để mô tả sinh động, đủ chính xác để không lệch thực tế
        safetySettings: [
            { category: "HARM_CATEGORY_HARASSMENT",        threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_HATE_SPEECH",       threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
        ]
    };

    // Gọi AI 1A (với cache nếu có)
    const sceneryRaw = await executeApiCall(applyCache(payloadScenery));

    // ── Parse: đọc sceneryRaw, tìm từng tag, trích nội dung bên trong dấu "" ──
    // Ví dụ: '[TONE: "u ám, lạnh lẽo"]' → trả về 'u ám, lạnh lẽo'
    // Nếu không tìm thấy tag → trả về giá trị mặc định (null hoặc chuỗi dự phòng)
    const parseTag = (text, tagName) => {
        const match = text.match(new RegExp(`\\[${tagName}:\\s*"([^"]+)"\\]`));
        return match ? match[1].trim() : null;
    };

    const actionScope   = parseTag(sceneryRaw, "ACTION_SCOPE")  || "Viết diễn biến trực tiếp, dừng tại điểm tự nhiên nhất.";
    const tone          = parseTag(sceneryRaw, "TONE")          || "";
    const npcsPresent   = parseTag(sceneryRaw, "NPCS_PRESENT")  || "";
    const interactables = parseTag(sceneryRaw, "INTERACTABLES") || "";

    // Xóa toàn bộ 4 dòng tag ra khỏi văn bản để hiển thị bối cảnh sạch lên màn hình
    const cleanSceneryText = sceneryRaw
        .replace(/\[ACTION_SCOPE:[^\]]*\]/g, "")
        .replace(/\[TONE:[^\]]*\]/g, "")
        .replace(/\[NPCS_PRESENT:[^\]]*\]/g, "")
        .replace(/\[INTERACTABLES:[^\]]*\]/g, "")
        .trim();

    // =========================================================================
    // BƯỚC 2: AI ĐẠI VĂN HÀO — VIẾT DIỄN BIẾN TIẾP THEO (không viết lại cảnh)
    // =========================================================================
    setApiPhase(1);

    // Xây dựng briefing động — chỉ thêm dòng nếu có dữ liệu
    const toneLine          = tone          ? `🎭 GIỌNG VĂN CHỦ ĐẠO: ${tone}` : "";
    const npcLine           = npcsPresent   ? `👥 NHÂN VẬT ĐƯỢC PHÉP XUẤT HIỆN: ${npcsPresent}\n   ⚠️ CẤM tự ý thêm nhân vật mới không có trong danh sách này.` : "";
    const interactablesLine = interactables ? `🔍 VẬT THỂ/CHI TIẾT ĐÁNG CHÚ Ý: ${interactables}` : "";
    const briefing = [toneLine, npcLine, interactablesLine].filter(Boolean).join("\n");

    // (v33) Inject thẻ NPC vắng mặt vào briefing — AI nhà văn biết bản sắc NPC để viết chính xác hơn
    const knowledgeForWriter = overrideKnowledgeBase || knowledgeBase;
    const allNpcs = [...(knowledgeForWriter.npcs || []), ...(knowledgeForWriter.companions || [])];
    const offSceneNpcsWithData = allNpcs.filter(n =>
        !n.isInScene && (n.TrueEgo || n.Persona || n.Goal || n.Plan?.length > 0)
    ).slice(0, 8); // Tối đa 8 NPC vắng mặt để không làm nặng prompt
    const npcLoreBlock = allNpcs
        .filter(n => n.TrueEgo || n.Persona || n.Goal || n.StateOfMind)
        .map(n => {
            const parts = [];
            if (n.TrueEgo) parts.push(`Bản ngã thật: ${n.TrueEgo}`);
            if (n.Persona) parts.push(`Vỏ bọc: ${n.Persona}`);
            if (n.StateOfMind) parts.push(`Tâm trạng hiện tại: ${n.StateOfMind}`);
            if (n.Goal) parts.push(`Mục tiêu: ${n.Goal}`);
            if (n.Boundaries) parts.push(`Ranh giới: ${n.Boundaries}`);
            const planSteps = Array.isArray(n.Plan) ? n.Plan.filter(p => !p.completed).map(p => p.text).slice(0,2).join('; ') : (n.Plan || '');
            if (planSteps) parts.push(`Kế hoạch: ${planSteps}`);
            return `• ${n.Name}${n.isInScene ? ' [Đang có mặt]' : ' [Vắng mặt]'}: ${parts.join(' | ')}`;
        }).join('\n');
    const npcLoreSection = npcLoreBlock ? `\n\n🧠 HỒ SƠ TÂM LÝ NHÂN VẬT (ĐỌC KỸ ĐỂ VIẾT ĐÚNG BẢN SẮC - TUYỆT ĐỐI TUÂN THỦ):\n${npcLoreBlock}` : '';

    // =========================================================================
    // (v43 - PARALLEL) Nếu severityPromise được truyền vào từ handleCustomAction,
    // await tại đây — lúc này AI 1A vừa xong (~3-5s) nên analyzeActionSeverity
    // đã chạy song song và gần như hoàn thành → overhead còn lại ≈ 0ms.
    // severityPromise trả về: { outcomeStatus, resolvedActionText }
    // =========================================================================
    let resolvedActionText = actionText;
    if (severityPromise) {
        const severityResult = await severityPromise;
        resolvedActionText = severityResult.resolvedActionText;
    }

    const storyPrompt = constructPrompt(resolvedActionText, isInitialCall, overrideKnowledgeBase, currentDateFull, currentTimeFull) +
`\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
LƯU Ý QUAN TRỌNG: Dưới đây là phần cảnh nền đã được hiển thị cho người đọc.
KHÔNG NÊN IN RA hoặc GIỚI THIỆU bất kỳ nhãn, tiêu đề, hoặc chú thích nào như "BỨC TRANH TĨNH".
CHỈ SỬ DỤNG phần nội dung trong dấu ngoặc ba kép làm NGUYÊN MẪU CẢNH — không được lặp lại hoặc mô tả lại.
"""
${cleanSceneryText}
"""
⚠️ Đoạn văn trong dấu ngoặc ba kép đã được hiển thị cho người đọc rồi.
TUYỆT ĐỐI CẤM mô tả lại bất kỳ chi tiết nào đã có trong đó:
không tả lại thời tiết, không tả lại ngoại hình nhân vật, không nhắc lại cảnh nền.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

🔴 LỆNH ĐẶC BIỆT: Ngươi LÀ NHÀ VĂN THƯỢNG THẶNG.
Hãy viết PHẦN TIẾP THEO — tức là diễn biến, hành động, cảm xúc nội tâm, lời thoại —
bắt đầu ngay từ câu đầu tiên mà KHÔNG nhắc lại cảnh vừa tả.
Viết như một đạo diễn vừa hô "Action!" sau khi máy quay đã thu xong cảnh mở đầu.

⏳ PHẠM VI HÀNH ĐỘNG (BẮT BUỘC TUÂN THỦ):
${actionScope}
CẤM viết vượt ra ngoài phạm vi này. Kết thúc đúng tại điểm dừng được chỉ định.

${briefing}${npcLoreSection}

📋 QUY TẮC KỸ THUẬT:
1. TUYỆT ĐỐI CẤM sử dụng bất kỳ thẻ lệnh hệ thống nào (Ví dụ: [MEMORY_ADD], [SKILL_LEARNED]...).
2. Chỉ cho phép dùng thẻ [SCENE_HEADER] ở đầu dòng nếu cần phân đoạn.
3. CẤM đưa ra lựa chọn.`;

    const payloadStory = {
        systemInstruction: {
            parts: [{
                text: SYSTEM_PROMPT_WRITER
            }]
        },
        contents: [...apiChatHistory, { role: "user", parts: [{ text: storyPrompt }] }],
        generationConfig: { temperature: 0.9 }, // AI 2: nhà văn — sáng tạo cao nhất, văn chương phong phú
        safetySettings: [
            { category: "HARM_CATEGORY_HARASSMENT",        threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_HATE_SPEECH",       threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
        ]
    };

    // (v32) STREAMING CHO AI 2: text hiện ra từng chữ thay vì đợi cả đoạn
    // Người chơi thấy phản hồi ngay sau vài giây — tổng thời gian xử lý không đổi
    let storyOnlyText = "";
    {
        // Hiển thị scenery ngay (phase 1 đã xong) trong khi stream AI 2
        setStreamingText(cleanSceneryText);
        setApiPhase(1);

        const streamPayload = applyCache(payloadStory);
        let streamRes = null;
        const streamUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_ID}:streamGenerateContent?alt=sse&key=`;
        streamRes = await fetchWithTimeout(streamUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(streamPayload)
        }, 60000);

        if (streamRes && streamRes.ok && streamRes.body) {
            const reader = streamRes.body.getReader();
            const decoder = new TextDecoder();
            let streamedSoFar = "";
            let buffer = "";
            
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                // SSE: mỗi chunk có dạng "data: {...}\n\n"
                const lines = buffer.split('\n');
                buffer = lines.pop() || ""; // Giữ lại dòng chưa hoàn chỉnh
                for (const line of lines) {
                    if (!line.startsWith('data: ')) continue;
                    const jsonStr = line.slice(6).trim();
                    if (jsonStr === '[DONE]') continue;
                    try {
                        const chunk = JSON.parse(jsonStr);
                        const chunkText = chunk?.candidates?.[0]?.content?.parts?.[0]?.text || '';
                        if (chunkText) {
                            streamedSoFar += chunkText;
                            // Cập nhật UI: scenery + stream đến đây
                            setStreamingText(cleanSceneryText + "\n\n" + streamedSoFar);
                        }
                    } catch(_) { /* ignore parse errors on partial chunks */ }
                }
            }
            storyOnlyText = streamedSoFar;
        } else {
            // Fallback về non-streaming nếu stream thất bại
            console.warn("[Stream AI 2] Stream thất bại, fallback về generateContent...");
            storyOnlyText = await executeApiCall(applyCache(payloadStory));
        }
        // Stream xong → clear streaming indicator (UI sẽ hiện final story từ storyHistory)
        setStreamingText('');
    }

    // =========================================================================
    // BƯỚC 3: GỘP BỐI CẢNH SẠCH + DIỄN BIẾN
    // storyOnlyText = phần diễn biến thuần tuý (KHÔNG có scenery)
    // displayText   = bối cảnh + diễn biến → hiển thị lên màn hình & lưu storyHistory
    // LƯU Ý QUAN TRỌNG: rawText (lưu vào chatHistory cho AI) = storyOnlyText THÔI
    //   → Không lưu cleanSceneryText vào history để tránh AI 2 lần sau thấy scenery 2 lần
    //     (lần 1 từ history, lần 2 từ storyPrompt dòng BỨC TRANH TĨNH)
    // =========================================================================
    const displayText = cleanSceneryText + "\n\n" + storyOnlyText;
    // storyOnlyText giữ nguyên để audit dùng (chỉ chứa diễn biến)

    // =========================================================================
    // BƯỚC 4: AI KIỂM TOÁN — CHỈ XUẤT THẺ LỆNH (PHASE 2)
    // =========================================================================
    setApiPhase(2);

    const textToScanForRadar = actionText;
    const currentContext = generatePrioritizedKnowledgeContext(
        overrideKnowledgeBase || knowledgeBase,
        gameSettings,
        memories,
        textToScanForRadar
    );

    // Lấy danh sách trạng thái đang có để AI không tạo duplicate
    const currentStatuses = (overrideKnowledgeBase || knowledgeBase).playerStatus || [];
    const statusListStr = currentStatuses.length > 0
        ? currentStatuses.map(s => `"${s.name}" (${s.type || 'neutral'}, còn: ${s.remainingMs != null ? Math.ceil(s.remainingMs/3600000)+'h' : (s.duration || 'vô hạn')})`).join(', ')
        : 'Không có';

    const auditPrompt = `Ngươi là HỆ THỐNG KIỂM TOÁN LOGIC GAME.
${worldDirectorContextRef.current ? worldDirectorContextRef.current + '\n' : ''}
${coreMemories && coreMemories.length > 0 ? `--- 🛑 KÝ ỨC CỐT LÕI (BẤT BIẾN - ƯU TIÊN TUYỆT ĐỐI) 🛑 ---\n${coreMemories.map(r => `- ${r.content}`).join('\n')}\n` : ''}
Dưới đây là BÁO CÁO TÌNH HÌNH TRƯỚC KHI HÀNH ĐỘNG:
${currentContext}

Còn dưới đây là ĐOẠN TRUYỆN VỪA XẢY RA:
"""
${storyOnlyText}
"""

NHIỆM VỤ TỐI THƯỢNG CỦA NGƯƠI:
Đọc kỹ Đoạn truyện trên, đối chiếu với Tình hình hiện tại và TRÍCH XUẤT TẤT CẢ HỆ QUẢ thành các THẺ LỆNH (Tags).

🔴 MỆNH LỆNH KIỂM TOÁN (BẮT BUỘC RÀ SOÁT TỪNG MỤC SAU ĐÂY):
1. [KÝ ỨC]: BẮT BUỘC có ít nhất 1 thẻ [MEMORY_ADD: "..."] để tóm tắt sự kiện, dù có chuyện gì xảy ra hay không!
2. [VẬT PHẨM]: Có nhận/mất/dùng đồ vật gì không? -> [ITEM_AQUIRED], [ITEM_CONSUMED], [ITEM_UPDATED]
3. [KỸ NĂNG]: Có luyện tập, giác ngộ hay học chiêu mới không? -> [SKILL_LEARNED], [SKILL_LEVEL_UP]
4. [TRẠNG THÁI CƠ THỂ/TINH THẦN] ← MỤC QUAN TRỌNG NHẤT:
   TRẠNG THÁI ĐANG CÓ: ${statusListStr}
   - Có bị thương, trúng độc, mệt mỏi, suy yếu, đau đớn? -> [STATUS_APPLIED_SELF: name="...", description="...", type="injury/debuff", duration="X hour/X day", effects="...", source="..."]
   - Có nhận buff, cảnh giới thăng cấp, thể chất tăng cường? -> [STATUS_APPLIED_SELF: name="...", type="buff", duration="vô hạn/X day", effects="...", source="..."]
   - CÓ TRẠNG THÁI TRÙNG TÊN với danh sách trên? -> TUYỆT ĐỐI CẤM tạo mới, BẮT BUỘC dùng [STATUS_UPDATED_SELF: Name="Tên GỐC giống hệt", NewDescription="...", Effects="..."]
   - Trạng thái đã khỏi/bị xóa? -> [STATUS_CURED_SELF: Name="Tên GỐC giống hệt"]
   - NPC bị thương/nhận buff? -> [STATUS_APPLIED_NPC: NPC="...", Name="...", Type="injury/buff/debuff", Duration="...", Effects="...", Description="..."]
   - NPC khỏi bệnh? -> [STATUS_CURED_NPC: NPC="...", Name="..."]
5. [NHÂN VẬT]: Có NPC mới? Cảm xúc/Quan hệ thay đổi? -> [LORE_NPC], [RELATIONSHIP_SET], [NPC_STATE_UPDATE], [NPC_MEMORY_ADD]
6. [THẾ GIỚI]: Nếu có biến cố vĩ mô/quốc gia/thế giới mà nhiều người biết đến, dùng [WORLD_EVENT_UPDATE: event_name=..., status=..., description="...", macroOutcome="Tác động xã hội/thế giới diện rộng", microOutcome="Tác động cụ thể lên nhân vật", deadline_days="..."]
   Ví dụ: khủng bố tấn công, đại dịch bùng phát, khe nứt bị vỡ mở đường quái vật tràn ra ngoài, hoặc ngày lễ thức tỉnh hàng năm.
   Nếu chỉ là thay đổi cục bộ trong một địa điểm thì dùng [LORE_LOCATION]. Nếu liên quan đến danh hiệu/truyền thuyết thì dùng [TITLE_ACQUIRED].
Sự kiện thế giới ở đây là biến cố có quy mô rộng, ảnh hưởng đến nhiều người, cộng đồng hoặc vùng lãnh thổ trong thế giới game. Ví dụ: khủng bố tấn công gây hoảng loạn, đại dịch lan rộng, khe nứt bị vỡ để quái vật tràn ra ngoài, hoặc ngày lễ thức tỉnh hàng năm.
KHÔNG phải sự kiện chỉ riêng tư một NPC, một căn phòng, một vật phẩm nhỏ.

🔴 LỆNH TỬ HÌNH:
- NGƯƠI CHỈ ĐƯỢC PHÉP IN RA DANH SÁCH CÁC THẺ LỆNH NẰM TRONG NGOẶC VUÔNG.
- CẤM TUYỆT ĐỐI VIẾT VĂN XUÔI, CẤM BÌNH LUẬN, CẤM GIẢI THÍCH!
- KHÔNG ĐƯỢC BỌC TRONG MARKDOWN BLOCK!
- PHẢI XUẤT ĐẦY ĐỦ MỌI THẺ LỆNH LIÊN QUAN, CẤM BỎ SÓT BẤT KỲ MỤC NÀO TRONG 6 MỤC TRÊN NẾU CÓ DỮ LIỆU THAY ĐỔI!`;

    const payloadAudit = {
        systemInstruction: {
            parts: [{
                text: SYSTEM_PROMPT_AUDITOR
            }]
        },
        contents: [{ role: "user", parts: [{ text: auditPrompt }] }],
        generationConfig: { temperature: 0.1 }, // AI 3: kiểm toán — chính xác tuyệt đối, không sáng tạo, chỉ trích xuất dữ liệu
        safetySettings: [
            { category: "HARM_CATEGORY_HARASSMENT",        threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_HATE_SPEECH",       threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
        ]
    };

    let tagsOnlyText = "";
    try {
        tagsOnlyText = await executeApiCall(applyCache(payloadAudit));
        tagsOnlyText = tagsOnlyText.replace(/```[a-zA-Z]*\n?/g, "").replace(/```/g, "").trim();
    } catch (auditError) {
        console.error("Lỗi Phase 2 (Kiểm toán) nhưng đã được bỏ qua để tránh crash game:", auditError);
        tagsOnlyText = `[MEMORY_ADD: "Hành động tiếp diễn bình thường."]`;
    }

    // =========================================================================
    // BƯỚC 5: KẾT HỢP TOÀN BỘ
    // rawText = displayText + tags → dùng để parse thẻ lệnh và hiển thị story
    // historyText = storyOnlyText + tags → lưu vào chatHistory (AI không thấy scenery 2 lần)
    // =========================================================================
    rawText = displayText + "\n\n" + tagsOnlyText;
    historyText = storyOnlyText + "\n\n" + tagsOnlyText;

    // Đăng ký turnId cho lượt này — dùng để hủy timeout nếu lượt mới bắt đầu
    const thisTurnId = crypto.randomUUID();
    latestTurnIdRef.current = thisTurnId;

    // =========================================================================
    // WORLD EVENT MANAGER — 1 AI riêng quản lý toàn bộ thẻ sự kiện
    // Chạy sau mỗi lượt, xử lý: merge trùng, xóa rác, chuẩn hóa deadline
    // =========================================================================
    setTimeout(async () => {
        if (latestTurnIdRef.current !== thisTurnId) {
            console.log('⏭️ [World Event Manager] Bỏ qua — lượt mới đã bắt đầu.');
            return;
        }
        try {
            const currentEvents = (overrideKnowledgeBase || knowledgeBase).worldEvents || [];
            if (currentEvents.length === 0) return;

            // Chuẩn bị dữ liệu gửi AI — giữ nguyên toàn bộ trường quan trọng
            const eventsForAI = currentEvents.map(e => ({
                id: e.id,
                event_name: e.event_name,
                status: e.status,
                macroOutcome: e.macroOutcome || e.outcome || '',
                microOutcome: e.microOutcome || '',
                deadline_days: e.deadline_days ?? null,
            }));

            const managerPrompt = `Bạn là HỆ THỐNG QUẢN LÝ SỰ KIỆN THẾ GIỚI cho một game nhập vai.
Dưới đây là danh sách thẻ sự kiện hiện tại (JSON):
${JSON.stringify(eventsForAI, null, 2)}

NHIỆM VỤ — thực hiện ĐỒNG THỜI tất cả các bước sau:

1. CHUẨN HÓA STATUS: Đổi mọi status tiếng Anh (ongoing/resolved/escalating...) hoặc mô tả lạ (Countdown 48h, Đếm ngược 3 ngày...) sang: "Đang diễn ra" | "Leo thang" | "Đã kết thúc" | "Tạm lắng" | "Nguy cấp" | "Sắp diễn ra".

2. CHUẨN HÓA DEADLINE: Nếu status hoặc tên có chứa thông tin thời gian (VD: "Còn 2 ngày", "48h", "3 ngày cuối", "Countdown 48h"), hãy trích xuất ra thành deadline_days (số thực, VD: 2.0 hoặc 0.5 cho 12 giờ). Xóa thông tin thời gian ra khỏi status và tên sự kiện.

3. MERGE TRÙNG: Gộp các thẻ về cùng 1 chủ đề/sự kiện thành 1 thẻ duy nhất. Giữ id của thẻ cũ nhất, tên rõ nghĩa nhất, status mới nhất, gộp outcome lại.

4. GIỮ NGUYÊN: Mọi thẻ đang diễn ra độc lập, quan trọng — không tự ý xóa. Chỉ merge khi thực sự trùng chủ đề.

QUY TẮC BẮT BUỘC:
- Trả về JSON array thuần túy, KHÔNG có markdown, KHÔNG có giải thích.
- Nếu không cần thay đổi gì: trả về []
- deadline_days là số (float) hoặc null — KHÔNG phải string.
- Giữ nguyên id của thẻ cũ khi merge (dùng id của thẻ cũ nhất trong nhóm).

FORMAT:
[{"id":"...","event_name":"...","status":"...","macroOutcome":"...","microOutcome":"...","deadline_days":null}]`;

            const apiKey = '';
            const wemModel = GEMINI_MODEL_ID;
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${wemModel}:generateContent?key=${apiKey}`;
            const res = await fetchWithRetry401(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ role: 'user', parts: [{ text: managerPrompt }] }],
                    generationConfig: { temperature: 0 }, // deterministic
                    safetySettings: [
                        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
                        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
                        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
                        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' }
                    ]
                })
            }, 20000);
            let data;
            try {
                data = await res.json();
            } catch (jsonErr) {
                console.log('✅ World Event Manager: phản hồi không phải JSON hợp lệ, bỏ qua:', jsonErr.message);
                return;
            }
            let resultText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '[]';
            resultText = resultText.replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, '').trim();

            // (SỬA LỖI) Guard: nếu AI trả về rỗng hoặc không phải JSON array thì bỏ qua
            if (!resultText || !resultText.startsWith('[')) {
                console.log('✅ World Event Manager: không cần thay đổi (AI trả về rỗng)');
                return;
            }
            // (SỬA LỖI v27) Sửa JSON bị cắt nửa chừng — tìm object cuối cùng hoàn chỉnh
            let safeJsonText = resultText;
            // Bước 1: Cắt tại } cuối cùng để loại bỏ object chưa hoàn chỉnh, rồi đóng array
            const lastCurly = safeJsonText.lastIndexOf('}');
            if (lastCurly !== -1) {
                safeJsonText = safeJsonText.substring(0, lastCurly + 1);
                if (!safeJsonText.trimEnd().endsWith(']')) {
                    safeJsonText = safeJsonText + ']';
                }
            }
            const lastBracket = safeJsonText.lastIndexOf(']');
            if (lastBracket === -1) {
                console.log('✅ World Event Manager: JSON không hợp lệ (thiếu dấu đóng ])');
                return;
            }
            safeJsonText = safeJsonText.substring(0, lastBracket + 1);
            let managed;
            try { managed = JSON.parse(safeJsonText); }
            catch(parseErr) {
                console.log('✅ World Event Manager: JSON parse thất bại, bỏ qua:', parseErr.message);
                return;
            }
            if (!Array.isArray(managed) || managed.length === 0) {
                console.log('✅ World Event Manager: không cần thay đổi');
                return;
            }

            // Apply kết quả: chỉ UPDATE thẻ theo kết quả AI, KHÔNG xóa theo AI
            // (closedTurns và logic xóa được xử lý bởi TICK_WORLD_EVENTS)
            managed.forEach(e => {
                dispatchKnowledge({ type: 'UPDATE_WORLD_EVENT', payload: {
                    ...e,
                    deadline_days: e.deadline_days != null ? parseFloat(e.deadline_days) : null,
                    addedTime: currentEvents.find(c => c.id === e.id)?.addedTime || new Date().toISOString(),
                    closedTurns: currentEvents.find(c => c.id === e.id)?.closedTurns || 0, // Giữ nguyên closedTurns thực
                }});
            });

            // Xóa các thẻ mà AI đã merge vào thẻ khác (id không còn trong managed)
            const managedIds = new Set(managed.map(e => e.id));
            currentEvents.forEach(e => {
                if (!managedIds.has(e.id)) {
                    console.log(`[World Event Manager] Merge/xóa thẻ: ${e.event_name}`);
                    dispatchKnowledge({ type: 'DELETE_WORLD_EVENT', payload: e.id });
                }
            });

            console.log(`✅ World Event Manager: ${currentEvents.length} → ${managed.length} sự kiện`);
        } catch(e) {
            console.error('World Event Manager error (bỏ qua):', e);
        }
    }, 8000); // Chạy sau 8s để không đụng với retry audit

    // Lần 1: chạy sau 30s — hủy nếu người chơi đã bắt đầu lượt mới
    setTimeout(async () => {
        if (latestTurnIdRef.current !== thisTurnId) {
            console.log("⏭️ [Lần 1] Bỏ qua — lượt mới đã bắt đầu (race condition guard).");
            return;
        }
        console.log("⏳ [Lần 1] Đang chạy kiểm toán bổ sung sau 30s...");
        try {
            await handleAuditMissingTags(['inventory', 'skills', 'status', 'npc', 'world', 'titles'], true);
            console.log("✅ [Lần 1] Hoàn thành.");
        } catch (err) {
            console.error("❌ [Lần 1] Lỗi:", err);
        }

        // Lần 2: luôn chạy thêm sau 15s tiếp theo để không bỏ sót thông tin
        setTimeout(async () => {
            if (latestTurnIdRef.current !== thisTurnId) {
                console.log("⏭️ [Lần 2] Bỏ qua — lượt mới đã bắt đầu (race condition guard).");
                return;
            }
            console.log("⏳ [Lần 2] Đang chạy kiểm toán bổ sung sau 15s tiếp theo...");
            try {
                await handleAuditMissingTags(['inventory', 'skills', 'status', 'npc', 'world', 'titles'], true);
                console.log("✅ [Lần 2] Hoàn thành.");
            } catch (err) {
                console.error("❌ [Lần 2] Lỗi:", err);
            }
        }, 15000);

    }, 30000);

        // --- XỬ LÝ TEXT CUỐI CÙNG ---
        let correctedText = rawText.replace(/```json/gi, '').replace(/```/g, '');

        const { story, choices: newChoices, newNpcNames: freshNpcNames } = await parseGeminiResponseAndUpdateState(
            correctedText, 
            knowledgeBase, 
            dispatchKnowledge 
        );
        
        setCurrentStory(story);
        setChoices(newChoices);
        
        const newStoryEntry = { type: 'story', content: story, id: crypto.randomUUID() };
        const nextStoryLength = storyHistory.length + 1; // Tính trước chiều dài để nổ trigger
        setStoryHistory(prev => [...prev, newStoryEntry]);

        const finalChatHistory = [...updatedChatHistory, { role: "model", parts: [{ text: historyText }], id: newStoryEntry.id }];
        setChatHistoryForGemini(finalChatHistory);

        // (v33) AUTO-FILL NPC MỚI: Chạy nền ngay sau mỗi lượt nếu có NPC vừa được tạo
        if (freshNpcNames && freshNpcNames.length > 0) {
            setTimeout(async () => {
                for (const npcName of freshNpcNames) {
                    try {
                        // Lấy NPC object mới nhất từ knowledgeBase (qua state function để tránh stale closure)
                        const freshNpc = (overrideKnowledgeBase || knowledgeBase).npcs?.find(
                            n => n.Name.toLowerCase() === npcName.toLowerCase()
                        ) || { Name: npcName };
                        console.log(`[Auto-Fill NPC] Đang điền thông tin cho NPC mới: ${npcName}`);
                        await handleAiQuickFillNpc(freshNpc);
                    } catch(e) {
                        console.warn(`[Auto-Fill NPC] Lỗi khi điền ${npcName}:`, e);
                    }
                }
            }, 2000); // Chờ 2s để parse xong hết các thẻ
        }

        // --- (MỚI GIAI ĐOẠN 3) NỔ TRIGGER TÓM TẮT MỖI 10 LƯỢT ---
        if (nextStoryLength > 0 && nextStoryLength % 10 === 0) {
            // Chạy ngầm hoàn toàn, không có await chặn UI
            summarizeRecentEvents(finalChatHistory, nextStoryLength);
        }

        // --- AUTO-RUN: AI PLAYER FILL mỗi 5 lượt (chạy nền, không block) ---
        if (nextStoryLength > 0 && nextStoryLength % 5 === 0) {
            setTimeout(() => {
                handleAiQuickFillPlayer(true).catch(e => console.warn('[Auto Player Fill] Lỗi nền:', e));
            }, 5000); // Đợi audit xong trước
        }

        // --- AUTO-RUN: AI KÍ ỨC CỐT LÕI mỗi 10 lượt (chạy nền, không block) ---
        if (nextStoryLength > 0 && nextStoryLength % 10 === 0) {
            setTimeout(() => {
                handleAiGenerateCoreMemory(true).catch(e => console.warn('[Auto Core Memory] Lỗi nền:', e));
            }, 10000); // Đợi audit + player fill xong trước
        }
        // --------------------------------------------------------

    } catch (error) {
        console.error('Error in callGeminiAPI:', error);
        const errorMessage = error.message || "Đã xảy ra lỗi không xác định.";
        setStoryHistory(prev => [...prev, { type: 'system', content: errorMessage, id: crypto.randomUUID() }]);
        setModalMessage({ show: true, title: 'Lỗi', content: errorMessage, type: 'error' });
    } finally {
        setIsLoading(false);
        setApiPhase(0); // <--- BẮT BUỘC THÊM DÒNG NÀY ĐỂ TRẢ GIAO DIỆN CHỜ VỀ 0
        isProcessingRef.current = false; // MỞ KHÓA CƠ HỌC KHI MỌI THỨ XONG XUÔI

        // --- AUTO-RUN SAU MỖI LƯỢT: AI tóm tắt NVC + Kí Ức Cốt Lõi (chạy nền, không chặn UI) ---
        setTimeout(() => {
            handleAiQuickFillPlayer(true).catch(e => console.warn('[Post-Turn Player Fill] Lỗi:', e));
        }, 3000);
        setTimeout(() => {
            handleAiGenerateCoreMemory(true).catch(e => console.warn('[Post-Turn Core Memory] Lỗi:', e));
        }, 6000);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatHistoryForGemini, knowledgeBase, parseGeminiResponseAndUpdateState, dispatchKnowledge, gameSettings]); 


    // *** NEW FUNCTION: generatePrioritizedKnowledgeContext ***
const generatePrioritizedKnowledgeContext = (knowledge, gameSettings, memories, textToScan) => {
    const contextParts = [];
    const joinOrNone = (arr, fn, header) => {
        if (arr && arr.length > 0) {
            contextParts.push(header);
            contextParts.push(arr.map(fn).join('\n'));
        }
    };

    const textToScanLower = (textToScan || '').toLowerCase();

    const npcsInScene = knowledge.npcs.filter(npc => npc.isInScene === true);
    
    // --- (ĐẠI PHẪU V14.9) RADAR QUÉT TÊN NGẦM CHỐNG MẤT TRÍ NHỚ ---
    // Lôi những NPC đang bị Off-screen nhưng vừa được người chơi/cốt truyện nhắc tên ra ánh sáng!
    const mentionedOffScreenNpcs = knowledge.npcs.filter(npc => {
        if (npc.isInScene) return false; // Đã xử lý ở trên
        const nameLower = npc.Name.toLowerCase();
        const nameParts = nameLower.split(' ');
        const lastName = nameParts[nameParts.length - 1];
        // Bắt tên ghép 2 chữ cuối (VD: Hoàng Minh, Ngọc Khuê)
        const lastTwoWords = nameParts.length > 1 ? nameParts.slice(-2).join(' ') : nameLower;

        // Nếu chuỗi hội thoại gần nhất có nhắc tên họ -> Bắt buộc lôi ký ức ra!
        return textToScanLower.includes(nameLower) || 
               (lastTwoWords.length > 3 && textToScanLower.includes(lastTwoWords)) ||
               (lastName.length > 2 && textToScanLower.includes(lastName));
    });

    const allRelevantChars = [...npcsInScene, ...mentionedOffScreenNpcs];
    const relevantCharNames = allRelevantChars.map(c => c.Name);

    joinOrNone(knowledge.playerStatus, item => `- ${item.name} (${item.type}): ${item.description}`, '--- Trạng Thái Hiện Tại (Thể xác & Tinh thần) ---');
    joinOrNone(knowledge.locations, loc => `- ${loc.Name}: ${loc.Description}`, '--- Địa Điểm Đã Biết ---');
    joinOrNone(knowledge.items, item => `- ${item.Name}: ${item.Description}`, '--- Vật Phẩm & Lore Thế Giới ---');

    // BƠM SỰ KIỆN THẾ GIỚI VÀO PROMPT ĐỂ AI NHÌN THẤY VÀ PHẢN ỨNG ĐÚNG
    const activeWorldEvents = (knowledge.worldEvents || []).filter(e => e.status !== 'resolved' && e.status !== 'cancelled');
    joinOrNone(activeWorldEvents, ev => `- [${ev.status || 'active'}] ${ev.event_name}${ev.macroOutcome ? ': ' + ev.macroOutcome : ''}${ev.deadline_days != null ? ' (Còn ~' + Math.round(ev.deadline_days) + ' ngày)' : ''}`, '--- Sự Kiện Thế Giới Đang Diễn Ra (ẢNH HƯỞNG ĐẾN BỐI CẢNH) ---');

    // BƠM DANH HIỆU VÀO PROMPT ĐỂ AI NHÌN THẤY VÀ PHẢN ỨNG
    joinOrNone(knowledge.titles, title => `- [${title.Scope || 'Chung'}] ${title.Name} (Phe: ${title.Faction || 'Tất cả'}): ${title.Effect || title.Description}`, '--- Danh Hiệu & Uy Danh Hiện Tại ---');

    joinOrNone(knowledge.playerSkills, skill => {
        const typeText = skill.Type ? ` (Loại: ${skill.Type})` : '';
        const tagsText = skill.Tags?.length > 0 ? ` (Thẻ: ${skill.Tags.join(', ')})` : '';
        const descText = skill.Description ? `: ${skill.Description}` : '';
        return `- ${skill.Name}${typeText}${tagsText}${descText}`;
    }, '--- Kỹ Năng Của Người Chơi ---');

    joinOrNone(allRelevantChars, char => {
        const isOffScreen = !char.isInScene ? " [ĐANG VẮNG MẶT / VỪA ĐƯỢC NHẮC TỚI]" : "";
        const statusText = char.statuses?.length > 0 ? ` Trạng thái: ${char.statuses.map(s => s.name).join(', ')}.` : '';
        const goalText = char.Goal ? ` (Mục tiêu: ${char.Goal})` : '';
        const boundariesText = char.Boundaries ? ` (Giới hạn/Đạo đức: ${char.Boundaries} -> CHÚ Ý: ĐÂY LÀ QUYỀN PHỦ QUYẾT TỐI CAO)` : '';
        const beliefsText = char.Beliefs ? ` (Niềm tin: ${char.Beliefs})` : '';
        
        // (FIX CHÍ MẠNG 3): Ép hệ thống dịch cả String lẫn Array để AI luôn nhìn thấy Kế Hoạch, khôi phục khả năng Auto-Planning!
        let planText = '';
        if (Array.isArray(char.Plan) && char.Plan.length > 0) {
            planText = `\n  * Kế hoạch: ${char.Plan.map(p => `${p.text} (${p.completed ? 'Đã hoàn thành' : 'Chưa hoàn thành'})`).join('; ')}`;
        } else if (typeof char.Plan === 'string' && char.Plan.trim() !== '') {
            planText = `\n  * Kế hoạch: ${char.Plan.trim()}`;
        }

        const trueEgoText = char.TrueEgo || char.Personality ? `\n  * BẢN NGÃ (Thật): ${char.TrueEgo || char.Personality}` : '';
        const personaText = char.Persona ? `\n  * VỎ BỌC (Đang diễn): ${char.Persona}` : '';
        const stateText = char.StateOfMind ? `\n  * TÌNH TRẠNG HIỆN TẠI: ${char.StateOfMind}` : '';
        
        let xungHoText = '';
        if (char.XungHoPlayer || char.XungHoNPC) {
            const playerCalls = char.XungHoPlayer ? `Ngươi (Main) gọi NPC này là '${char.XungHoPlayer}'.` : '';
            const npcCalls = char.XungHoNPC ? ` Họ gọi ngươi (Main) là '${char.XungHoNPC}'.` : '';
            xungHoText = `\n  * 🔴 [LỆNH TỐI CAO VỀ XƯNG HÔ]: BẮT BUỘC xưng hô ĐÚNG như sau: ${playerCalls}${npcCalls} TUYỆT ĐỐI CẤM TỰ Ý THAY ĐỔI DÙ TÌNH CẢM ĐI LÊN!`;
        }

        // Bơm toàn bộ Hạt Nhân PSYCHE vào não AI
        return `- Tên chuẩn: "${char.Name}"${isOffScreen}\n  * Mô tả: ${char.Description || 'Chưa rõ'}${trueEgoText}${personaText}${stateText}${boundariesText}${goalText ? '\n  * Mục tiêu: ' + goalText.trim() : ''}${planText}${beliefsText ? '\n  * Niềm tin: ' + beliefsText.trim() : ''}${statusText ? '\n  * ' + statusText.trim() : ''}${xungHoText}`;
    }, '--- Nhân Vật Liên Quan Trong Lượt Này ---');
    
    const relationshipsRelevant = Object.entries(knowledge.relationships || {})
        .filter(([npcName]) => relevantCharNames.includes(npcName));
    if (relationshipsRelevant.length > 0) {
        contextParts.push('--- Mối Quan Hệ Liên Quan ---');
        relationshipsRelevant.forEach(([npcName, emotions]) => {
            const emotionStrings = emotions.map(e => `${e.emotion}: ${e.level}`).join(', ');
            contextParts.push(`- ${npcName}: ${emotionStrings}`);
        });
    }

    // --- (MỚI GIAI ĐOẠN 2) SỔ THÙ VẶT - THEO DÕI KẺ THÙ / NGƯỜI YÊU NGẦM ---
    const strongKeywords = ['cực', 'vô cùng', 'thù', 'đậm', 'tuyệt đối', 'chết', 'ghét', 'yêu', 'cuồng', 'say đắm', 'tri kỷ', 'sinh tử'];
    const offScreenImportantRels = Object.entries(knowledge.relationships || {})
        .filter(([npcName]) => !relevantCharNames.includes(npcName)) // Những người KHÔNG liên quan
        .map(([npcName, emotions]) => {
            const strongEmotions = emotions.filter(e => 
                strongKeywords.some(k => (e.level && e.level.toLowerCase().includes(k)) || (e.emotion && e.emotion.toLowerCase().includes(k)))
            );
            if (strongEmotions.length > 0) {
                return `- ${npcName} (Đang vắng mặt): ${strongEmotions.map(e => `${e.emotion} (${e.level})`).join(', ')}`;
            }
            return null;
        })
        .filter(Boolean);

    if (offScreenImportantRels.length > 0) {
        contextParts.push('--- Sổ Thù Vặt (Tình cảm mãnh liệt từ NPC vắng mặt) ---');
        contextParts.push(offScreenImportantRels.join('\n'));
    }

    // (MỚI - BƯỚC 1 MẠNG LƯỚI): Bơm Mạng lưới quan hệ chéo vào Prompt để AI nội suy thái độ
    if (knowledge.npcRelationships && Object.keys(knowledge.npcRelationships).length > 0) {
        const interNpcLines = [];
        Object.entries(knowledge.npcRelationships).forEach(([subject, targets]) => {
            // Chỉ nạp vào prompt nếu 1 trong 2 người đang liên quan đến cốt truyện lượt này
            if (relevantCharNames.includes(subject) || Object.keys(targets).some(t => relevantCharNames.includes(t))) {
                Object.entries(targets).forEach(([target, emotions]) => {
                    const emoString = emotions.map(e => `${e.emotion} (${e.level})`).join(', ');
                    interNpcLines.push(`- ${subject} đối với ${target}: ${emoString}`);
                });
            }
        });
        if (interNpcLines.length > 0) {
            contextParts.push('--- Mạng Lưới Quan Hệ Giữa Các NPC ---');
            contextParts.push(interNpcLines.join('\n'));
        }
    }
    // -----------------------------------------------------------------------

    const pinnedMemories = memories.filter(m => m.pinned);
    joinOrNone(pinnedMemories, mem => `- ${mem.content.replace(/\n/g, ' ')}`, '--- KÝ ỨC ĐÃ GHIM (QUAN TRỌNG) ---');

    const unpinnedMemories = memories.filter(m => !m.pinned);
    joinOrNone(unpinnedMemories, mem => `- ${mem.content.replace(/\n/g, ' ')}`, '--- KÝ ỨC TẠM THỜI (GẦN ĐÂY) ---');

    const otherNpcs = knowledge.npcs.filter(npc => !relevantCharNames.includes(npc.Name));
    if (otherNpcs.length > 2) {
        joinOrNone(otherNpcs.slice(0, 2), npc => `- ${npc.Name} (Không có mặt)`, '--- NPC Khác ---');
    }

    const finalContext = contextParts.join('\n\n');
    return finalContext || 'Chưa có thông tin bối cảnh.';
};

// --- (MỚI GIAI ĐOẠN 2) HÀM QUẢN LÝ TỐC ĐỘ THĂNG CẤP ---
const getProgressionRules = (difficulty, difficultyDescription) => {
    // ÉP AI BẰNG ĐỊNH LƯỢNG TOÁN HỌC CHỨ KHÔNG DÙNG TỪ NGỮ CHUNG CHUNG
    switch (difficulty) {
        case 'Dễ':
            return `[CHẾ ĐỘ DỄ]: ${difficultyDescription} -> LỆNH AI: Ưu tiên trải nghiệm mượt mà. Cho phép xuất thẻ [SKILL_LEVEL_UP] dễ dàng.`;
        case 'Thường':
            return `[CHẾ ĐỘ THƯỜNG]: ${difficultyDescription} -> LỆNH AI: Giữ nhịp độ chân thực. Yêu cầu ít nhất vài tuần trong game mới được cấp 1 thẻ [SKILL_LEVEL_UP].`;
        case 'Khó':
            return `[CHẾ ĐỘ KHÓ (CẢNH BÁO ĐỎ)]: ${difficultyDescription} -> LỆNH TỐI CAO CHO AI: Ngươi BẮT BUỘC phải làm khó người chơi. 🔴 CẤM XUẤT THẺ [SKILL_LEVEL_UP] NẾU THỜI GIAN LUYỆN TẬP DƯỚI 6 THÁNG! Bắt buộc tạo ra bình cảnh, chấn thương nếu người chơi nóng vội.`;
        case 'Ác Mộng':
            return `[CHẾ ĐỘ ÁC MỘNG (CẢNH BÁO ĐEN)]: ${difficultyDescription} -> LỆNH TỐI CAO CHO AI: 🔴 CẤM THĂNG CẤP! Nếu người chơi yêu cầu luyện tập, hãy miêu tả sự đau đớn tột cùng, cơ bắp rách nát nhưng cảnh giới vẫn dậm chân tại chỗ. Phải có kỳ ngộ sinh tử hoặc bế quan trên 3 năm mới được nhả 1 thẻ [SKILL_LEVEL_UP]. Ép người chơi vào đường cùng!`;
        case 'Địa Ngục':
            return `[CHẾ ĐỘ ĐỊA NGỤC (TRA TẤN)]: ${difficultyDescription} -> LỆNH TỐI CAO CHO AI: NGƯƠI LÀ MỘT QUẢN TRÒ TÀN NHẪN. Từ chối 99% mọi nỗ lực của người chơi. Bất kỳ quyết định rủi ro nào cũng BẮT BUỘC dẫn đến [STATUS_APPLIED_SELF: type="injury"]. Kẻ thù sẽ dùng thủ đoạn thâm độc nhất để triệt hạ NVC. Thăng cấp bị khóa vĩnh viễn cho đến khi có phép màu.`;
        case 'Tuỳ Chỉnh AI':
            return `[TUỲ CHỈNH BỞI AI]: Dựa theo mô tả độ khó sau: "${difficultyDescription}". Ngươi BẮT BUỘC tuân thủ mức độ tàn khốc của mô tả này.`;
        default:
            return "Tốc độ thăng cấp bình thường.";
    }
};
// --------------------------------------------------------

// (v32) PROMPT SIÊU GỌN CHO AI 1A — Chỉ cần: bối cảnh vật lý, NPC trong scene, trạng thái nhân vật
// Không cần: SUFFIX_CHECKLIST, hướng dẫn thẻ lệnh, lịch sử dài, fanfic protocol
const constructPrompt1A = (actionText, isInitial = false, overrideKnowledgeBase = null, currentDateStr = '', currentTimeStr = '') => {
    const knowledgeToUse = overrideKnowledgeBase || knowledgeBase;

    // Thời gian hiện tại
    const timeInfo = currentDateStr ? `${currentDateStr}, ${currentTimeStr}` : 'Xem bối cảnh';

    // NPC đang có mặt trong scene
    const npcsInScene = knowledgeToUse.npcs.filter(n => n.isInScene);
    const companionsInScene = knowledgeToUse.companions.filter(c => c.isInScene);
    const allInScene = [...npcsInScene, ...companionsInScene];
    const npcBlock = allInScene.length > 0
        ? allInScene.map(n => `- ${n.Name}${n.Appearance ? ': ' + n.Appearance.substring(0, 120) : ''}${n.StateOfMind ? ' [Tâm trạng: ' + n.StateOfMind + ']' : ''}`).join('\n')
        : 'Không có';

    // Trạng thái nhân vật chính (chỉ lấy trạng thái đang hiệu lực)
    const activeStatuses = (knowledgeToUse.playerStatus || []).filter(s => s.remainingMs == null || s.remainingMs > 0);
    const statusBlock = activeStatuses.length > 0
        ? activeStatuses.map(s => `- ${s.name} (${s.type || 'neutral'}): ${(s.description || '').substring(0, 80)}`).join('\n')

        : 'Không có';

    // Vị trí / cảnh gần nhất từ storyHistory
    const recentStory = storyHistory.filter(i => i.type === 'story').slice(-1)[0]?.content || '';
    // Trích header cảnh (SCENE_HEADER) từ lịch sử gần nhất nếu có
    const sceneHeaderMatch = recentStory.match(/\[SCENE_HEADER:[^\]]+\]/);
    const lastSceneHeader = sceneHeaderMatch ? sceneHeaderMatch[0] : '';

    // Đặc điểm nhân vật chính
    const charExtraInfo = [
        gameSettings.characterAge ? `${gameSettings.characterAge} tuổi` : '',
        gameSettings.characterHeightCm ? `${gameSettings.characterHeightCm}cm` : '',
        gameSettings.characterOccupation || ''
    ].filter(Boolean).join(', ');
    const charInfo = `${gameSettings.characterName}, ${gameSettings.characterGender}${charExtraInfo ? ', ' + charExtraInfo : ''}, ${gameSettings.characterBackstory ? gameSettings.characterBackstory.substring(0, 100) : ''}`;

    const action1APrompt = isInitial
        ? `Đây là lượt mở đầu. Bối cảnh: ${gameSettings.theme} — ${gameSettings.setting}.`
        : `HÀNH ĐỘNG: "${actionText}"`;

    return `BỐI CẢNH VẬT LÝ HIỆN TẠI:
- Thời gian: ${timeInfo}
- Nhân vật chính: ${charInfo}
- Cảnh gần nhất: ${lastSceneHeader || 'Chưa xác định'}

TRẠNG THÁI NHÂN VẬT CHÍNH:
${statusBlock}

NHÂN VẬT ĐANG CÓ MẶT TRONG CẢNH:
${npcBlock}

${action1APrompt}`;
};

const constructPrompt = (actionText, isInitial = false, overrideKnowledgeBase = null, currentDateStr = '', currentTimeStr = '') => {
    
    // (FIX V15.0) LỖ HỔNG NSFW: Gọi thẳng hàm Giao thức NSFW Bậc Thầy đã thiết kế thay vì dùng dòng lệnh "tinh tế" mờ nhạt
    const nsfwInstruction = getNsfwDirectives(gameSettings); 

    // --- (MỚI) BỔ SUNG VĂN PHONG KỂ CHUYỆN (NARRATOR STYLE) ---
    let styleInstruction = "";
    switch (gameSettings.narratorStyle) {
        case 'Kiếm Hiệp / Cổ Đại':
            styleInstruction = "🔴 [LỆNH TỐI CAO VỀ VĂN PHONG]: BỐI CẢNH CỔ ĐẠI. TUYỆT ĐỐI CẤM sử dụng từ vựng hiện đại, khoa học, tiếng lóng, hoặc văn phong phương Tây (như 'logic', 'stress', 'hệ thống', 'ok', 'balo', 'calo'). BẮT BUỘC dùng 100% từ thuần Việt cổ hoặc Hán Việt (tại hạ, huynh đài, đan điền, khách điếm, nén bạc, bao nải). Hành văn mang âm hưởng Kim Dung/Cổ Long: phong trần, sương máu, gãy gọn.";
            break;
        case 'Đông Phương Huyền Huyễn':
            styleInstruction = "🔴 [LỆNH TỐI CAO VỀ VĂN PHONG]: BỐI CẢNH TU TIÊN. TUYỆT ĐỐI CẤM mọi từ ngữ khoa học kỹ thuật hiện đại. Phải dùng từ ngữ tu đạo (bản tọa, đạo hữu, linh khí, pháp bảo, thức hải, phi thăng, thiên đạo, sâu kiến). Tả cảnh thiên nhiên hùng vĩ, mờ ảo, thần bí. Xưng hô phải mang đậm nét phân giai cấp thực lực.";
            break;
        case 'Tây Phương Kỳ Huyễn (Fantasy)':
            styleInstruction = "🔴 [LỆNH TỐI CAO VỀ VĂN PHONG]: BỐI CẢNH CHÂU ÂU TRUNG CỔ/FANTASY. TUYỆT ĐỐI CẤM dùng từ Hán Việt (không dùng 'huynh đệ', 'tại hạ', 'tu vi', 'chưởng'). Hãy dùng: 'Ngài', 'Phu nhân', 'Ma pháp', 'Khí túc', 'Hiệp sĩ', 'Quý tộc'. Sử dụng cấu trúc câu dài, miêu tả chi tiết kiến trúc Gothic, hầm ngục, lâu đài.";
            break;
        case 'Lịch Sử Quân Sự':
            styleInstruction = "🔴 [LỆNH TỐI CAO VỀ VĂN PHONG]: BỐI CẢNH CHIẾN TRANH. Thiết huyết, dứt khoát, hào hùng. TUYỆT ĐỐI CẤM văn phong sến súa, bi lụy ướt át. Tập trung tả kỹ chiến thuật, sa bàn, đội hình quân sự, binh khí và sự tàn khốc của chiến trường. Lời thoại đanh thép.";
            break;
        case 'Đô Thị Hiện Đại':
            styleInstruction = "🔴 [LỆNH TỐI CAO VỀ VĂN PHONG]: BỐI CẢNH HIỆN ĐẠI. Nhịp độ dồn dập, thực dụng. CẤM dùng từ cổ đại. Cho phép dùng tự do khái niệm công nghệ, tài chính, siêu xe, mạng xã hội, tiếng lóng. Hành văn hiện đại, mượt mà.";
            break;
        default:
            styleInstruction = "- **VĂN PHONG:** Viết tự nhiên, mượt mà, phù hợp với bối cảnh thế giới đang diễn ra.";
            break;
    }

    // --- (MỚI) GIAO THỨC DUNG HỢP ĐA VŨ TRỤ (CROSSOVER) ---
    const isCrossover = gameSettings.isFanfiction && gameSettings.fanfictionIP && 
                        (gameSettings.fanfictionIP.includes(',') || 
                         gameSettings.fanfictionIP.toLowerCase().includes(' x ') || 
                         gameSettings.fanfictionIP.toLowerCase().includes(' và '));
    
    const crossoverProtocol = isCrossover ? `
5. DUNG HỢP ĐA VŨ TRỤ (CROSSOVER): Phát hiện người chơi kết hợp nhiều thế giới. Ngươi TUYỆT ĐỐI KHÔNG được giảm sức mạnh (Nerf) một cách vô lý chỉ để cân bằng. Hãy xử lý chênh lệch bằng các quy tắc:
   - XUNG ĐỘT TÀI NGUYÊN: Khác biệt thế giới dẫn đến thiếu hụt năng lượng (VD: Kỹ năng tu tiên cạn linh khí ở thế giới khoa học, công nghệ hết pin ở thời cổ đại).
   - KHẮC CHẾ KHÁI NIỆM: Giáp vật lý siêu cường có thể bị xuyên thủng bởi bùa chú linh hồn. Sức mạnh tuyệt đối vẫn có thể thua mưu hèn kế bẩn.
   - CHUYỂN DỊCH XUNG ĐỘT: Nếu người chơi áp đảo hoàn toàn về vũ lực, hãy thách thức họ bằng các vấn đề Đạo đức, Trinh thám, Xã hội hoặc Luật nhân quả của thế giới đó thay vì chém giết.` : '';

    // --- GIAO THỨC ĐỒNG NHÂN (FANFICTION PROTOCOL) ---
    const fanfictionProtocol = gameSettings.isFanfiction && gameSettings.fanfictionIP ? `
--- [GIAO THỨC ĐỒNG NHÂN & BẢO TOÀN NGUYÊN TÁC] ---
Thế giới này dựa trên nguyên tác: "${gameSettings.fanfictionIP}". 
1. 🧠 TRUY XUẤT KIẾN THỨC GỐC: Trước khi viết, hãy quét bộ nhớ về "${gameSettings.fanfictionIP}". Sử dụng đúng thuật ngữ kỹ thuật, địa danh và sự kiện then chốt.
2. 🎭 CHỐNG OOC TUYỆT ĐỐI: Lời thoại và hành động của nhân vật nguyên tác PHẢI khớp với tính cách của họ tại thời điểm đó trong truyện gốc. 
   - VD: Sasuke thời kỳ đầu phải mang đầy thù hận và xa cách. Tony Stark phải có sự kiêu ngạo và hài hước châm biếm. 
   - 🔴 CẤM biến nhân vật gốc thành "con rối" xoay quanh Main. Họ có lý tưởng và mục tiêu riêng, không bao giờ hy sinh bản sắc chỉ để làm hài lòng Main.
3. 🦋 HIỆU ỨNG HỒ ĐIỆP CÓ KIỂM SOÁT: Cho phép thay đổi cốt truyện nếu Main can thiệp, NHƯNG các nhân vật khác sẽ phản ứng với sự thay đổi đó theo đúng bản chất của họ (Nghi ngờ, đề phòng, hoặc đối đầu) chứ không mặc nhiên chấp nhận.
4. 🎙️ XƯNG HÔ NGUYÊN TÁC: Bắt buộc dùng đúng cách xưng hô đặc thù của tác phẩm (VD: -kun, -san trong Anime; "Ngài/Tôi" trong Fantasy cổ điển).` : '';
    // -------------------------------------------------------------------

    // --- GIAO THỨC ĐẠI ĐẠO KIỂM KÊ (REACTION PROTOCOL) ---
    const reactionProtocol = gameSettings.isReactionMode ? `
--- 📺 [GIAO THỨC TỐI CAO: ĐẠI ĐẠO KIỂM KÊ / LỘ SÁNG / VIDEO REACTION] 📺 ---
🔴 CẢNH BÁO HỆ THỐNG: CHẾ ĐỘ NÀY ĐÌNH CHỈ LỆNH "CHỐNG TOÀN TRI" VÀ "CHỐNG TÂNG BỐC"! Ngươi giờ đây là Đạo Diễn của một Màn Hình Khổng Lồ chiếu rọi vạn giới / toàn cầu.

1. ⚖️ TỶ LỆ VÀNG (30/70): Chỉ dùng TỐI ĐA 30% văn bản để tả nội dung Video trên màn hình. 70% CÒN LẠI BẮT BUỘC dùng để "Lia Camera" miêu tả phản ứng của khán giả ở các không gian/thế giới khác nhau.
2. 🎥 QUY TẮC LIA CAMERA (BẮT BUỘC): Trong mỗi lượt phản hồi, phải lia camera tả biểu cảm của ÍT NHẤT 2-3 nhóm người khác nhau:
   - Nhóm Kẻ thù/Kẻ từng khinh thường Main: Tả sự run lẩy bẩy, toát mồ hôi hột, kinh hãi tột độ, hối hận xanh ruột, quỳ gối tuyệt vọng.
   - Nhóm Nữ chính/Người thân/Đồng đội cũ: Rơi nước mắt, bưng mặt khóc nức nở, đau lòng tột độ, nhận ra mình đã trách nhầm Main bấy lâu nay.
   - Nhóm Quần chúng/Đại năng ẩn thế: Hít một ngụm khí lạnh, trợn mắt há mồm, sùng bái ngập trời, cảm thấy tam quan sụp đổ.
3. 📖 TỪ VỰNG "SẢNG VĂN" (BẮT BUỘC DÙNG): Phải dùng các cụm từ Hí Kịch phóng đại: "Tam quan vỡ vụn", "Đồng tử co rút kịch liệt", "Da đầu tê dại", "Chấn động vạn giới", "Hít sâu một ngụm khí lạnh", "Cả thế giới tĩnh lặng chết chóc", "Sợ hãi đến mức linh hồn run rẩy".
4. 🧘‍♂️ VỊ THẾ CỦA MAIN: Người chơi (Main) hiện tại CHỈ LÀ NGƯỜI XEM (hoặc đang ẩn náu). CẤM ép Main phải đứng lên chiến đấu nếu họ không ra lệnh. Hãy miêu tả sự đối lập giữa dáng vẻ nhàn nhã, bình thường của Main ở hiện tại với sự vĩ đại, bi tráng, tàn khốc trên màn hình.
5. 🎬 ĐỊNH DẠNG: ĐƯỢC PHÉP dùng thẻ \`[INTERLUDE: Type="Reaction"]\` tự do để đóng khung các cảnh phản ứng ở nơi khác nhằm tăng tính điện ảnh.` : '';
    // -------------------------------------------------------------------

    // --- (MỚI GIAI ĐOẠN 3) GIAO THỨC ĐA VŨ TRỤ CHUYÊN SÂU ---
    const multiverseProtocol = `
--- [GIAO THỨC ĐA VŨ TRỤ: THỜI GIAN, PHI THĂNG & TIẾN HÓA] ---
1. QUY MÔ THỜI GIAN & KHÔNG GIAN (TIME SCALING): Hãy tự động nhận diện bối cảnh. NẾU đây là thế giới Tu Tiên, Cao Võ, Huyền Huyễn (nơi tuổi thọ dài hàng trăm/ngàn năm, bản đồ siêu rộng lớn):
   - Di chuyển giữa các thành trì, quốc gia phải mất hàng tháng, hàng năm.
   - Bế quan, luyện võ, ngộ đạo BẮT BUỘC phải tính bằng tháng, năm, thậm chí thập kỷ. CẤM dùng đơn vị "vài giờ", "vài ngày" cho những lần tu luyện lớn. Các sự kiện trên giang hồ cũng cần thời gian dài để lan truyền và ấp ủ.
2. TIẾN HÓA KỸ NĂNG (ANTI-STAGNATION): Đừng bị lừa bởi ngữ nghĩa! "Viên Mãn" hay "Đại Thành" KHÔNG PHẢI LÀ GIỚI HẠN CUỐI CÙNG nếu luật thế giới còn mức cao hơn (như Hóa Cảnh, Đạo Cảnh, Quy Chân). BẮT BUỘC tiếp tục xuất thẻ \`[SKILL_LEVEL_UP]\` để thăng lên các cảnh giới siêu việt này nếu người chơi có đốn ngộ!
3. QUY TẮC ĐỔI MAP (PHI THĂNG/XUYÊN KHÔNG): Nếu phát hiện người chơi di chuyển sang một thế giới/vũ trụ hoàn toàn mới (VD: Phi thăng lên giới diện cao hơn, hoặc bị truyền tống sang thế giới khác):
   - (BẮT BUỘC) Sử dụng thẻ \`[REALM_ASCENSION]\` ngay lập tức để hệ thống dọn dẹp NPC và Địa điểm của thế giới cũ.
   - (ĐIỀU CHỈNH TƯƠNG ĐỐI): Đánh giá lại sức mạnh hiện tại của người chơi. Nếu map mới có ngưỡng sức mạnh (Power ceiling) cao hơn hẳn, HÃY chủ động dùng thẻ \`[SKILL_LEVEL_UP]\` để "Giáng cấp" (Downgrade) mô tả và thứ hạng kỹ năng của người chơi cho phù hợp với tiêu chuẩn của map mới (VD: Kỹ năng "Hủy Diệt Thế Giới" ở map cũ chỉ tương đương "Kích đập đá" ở map mới).
4. QUY TẮC VÔ HẠN LƯU (CHỦ THẦN/HỆ THỐNG): Nếu bối cảnh mang phong cách làm nhiệm vụ luân hồi:
   - TÀI NGUYÊN: Quản lý "Điểm Sinh Tồn/Luân Hồi" như một vật phẩm. Dùng thẻ \`[ITEM_UPDATED: Name="Điểm Luân Hồi", Uses=Số điểm]\` để cộng/trừ điểm.
   - VÙNG AN TOÀN (HUB): Mọi giao dịch cường hóa, mua huyết thống đa vũ trụ CHỈ được phép diễn ra tại Không Gian Chủ Thần (Hoặc vùng nghỉ ngơi).`;

    const initialWorldElementsString = gameSettings.initialWorldElements.map(el => `- Loại: ${el.type}, Tên: ${el.name}, Mô tả: ${el.description}`).join('\n');
    
    // --- (FIX CỐT LÕI) TUYẾN PHÒNG THỦ SỐ 5: BĂNG KEO KÝ ỨC DÀI HƠN ---
    // Nâng từ 3 lên 5 lượt truyện gần nhất để AI giữ được mạch hội thoại và cảm xúc liền mạch
    const recentStoryItems = storyHistory.filter(item => item.type === 'story').slice(-5);
    let recentStoryContext = 'Đây là lượt đi đầu tiên.';
    if (recentStoryItems.length > 0) {
        recentStoryContext = recentStoryItems.map((item, index) => 
            `[Diễn biến -${recentStoryItems.length - index}]:\n${item.content}`
        ).join('\n\n');
    }
    // -------------------------------------------------------------------

    // --- (MỚI GIAI ĐOẠN 2.3 & TĂNG IQ) BỘ TIÊM NGỮ CẢNH ĐỘNG (CHAMELEON INJECTOR) ---
    let dynamicDirectorNote = "";
    if (!isInitial) {
        const lowerAction = actionText.toLowerCase();
        const lowerRecentStory = recentStoryContext.toLowerCase();
        
        // Radar quét từ khóa hành động
        const combatKeywords = ['đánh', 'chém', 'đâm', 'giết', 'tấn công', 'né', 'đấm', 'đá', 'bắn', 'phép', 'phóng', 'giáng', 'chiêu', 'võ', 'rút kiếm', 'chưởng', 'vung', 'trảm'];
        const investigateKeywords = ['nhìn', 'quan sát', 'nghe', 'hỏi', 'tìm', 'lén', 'theo dõi', 'điều tra', 'nghi ngờ', 'xem xét', 'lục soát'];
        // (FIX LỖI NHẬN NHẦM V13.0) Bỏ các từ mơ hồ, dùng các từ hành động vật lý cụ thể hơn, thêm từ khóa mạnh
        const nsfwKeywords = ['hôn sâu', 'cởi đồ', 'lột đồ', 'vuốt ve', 'xoa bóp', 'liếm', 'sờ soạng', 'mút', 'nếm', 'ân ái', 'làm tình', 'lên giường', 'giao hợp', 'chạm vào vùng kín', 'luồn tay', 'khiêu khích', 'đè', 'cắn', 'nhấp', 'rên', 'cởi'];
        
        // (FIX V15.1) NHẬN DIỆN MẠCH TRUYỆN ĐANG LÀ NSFW
        // Nếu mạch truyện gần nhất đang chứa các từ khóa nhạy cảm, và người chơi không ra lệnh dừng lại, thì mặc định là đang tiếp tục NSFW.
        const isCurrentlyNsfwScene = /(khoái cảm|rên rỉ|ướt át|thở dồn dập|ân ái|làm tình|giao hợp|nhạy cảm|đê mê|cởi đồ|trần truồng|da thịt|ma sát)/i.test(lowerRecentStory);
        const isNsfwAction = nsfwKeywords.some(k => lowerAction.includes(k));
        const isContinuingNsfw = isCurrentlyNsfwScene && !/(dừng lại|mặc đồ|buông ra|đẩy ra|ngừng|đứng dậy|ra khỏi)/i.test(lowerAction);
        
        // --- TĂNG IQ: RADAR ĐẠO DIỄN VÔ HÌNH ---
        const suicideKeywords = ['tự sát', 'nhảy lầu', 'cắn lưỡi', 'chết đi', 'tự tử', 'chặt đầu mình'];
        const godModeKeywords = ['vô địch', 'giết hết tất cả', 'hủy diệt vũ trụ', 'xóa sổ', 'trở thành thần', 'điều khiển tâm trí tất cả', 'búng tay bốc hơi'];
        const povShiftKeywords = ['chuyển cảnh', 'trong khi đó', 'góc nhìn', 'kể về', 'chỗ của', 'tình hình của', 'quay sang', 'mặt khác'];

        if (gameSettings.isReactionMode) {
            dynamicDirectorNote = "\n\n🎥 LƯU Ý ĐẠO DIỄN (KIỂM KÊ LỘ SÁNG TỐI QUAN TRỌNG): ĐANG PHÁT SÓNG VIDEO ĐA VŨ TRỤ! Tắt toàn bộ não kể chuyện thông thường đi! Ngươi BẮT BUỘC phải dùng 70% số chữ trong lượt này để lia Camera soi cận cảnh biểu cảm của khán giả. Đứa nào 'sợ hãi tột độ'? Đứa nào 'hối hận hộc máu'? Đứa nào 'sùng bái quỳ lạy'? VIẾT RA NGAY! Nhớ cài cắm các cụm từ: 'Hít một ngụm khí lạnh', 'Da đầu tê dại', 'Tam quan vỡ vụn'!";
        } else if (suicideKeywords.some(k => lowerAction.includes(k))) {
            dynamicDirectorNote = "\n\n💀 LƯU Ý ĐẠO DIỄN (TỐI QUAN TRỌNG): Người chơi đang có ý định tự sát hoặc hành động cực kỳ vô lý/tuyệt vọng. HÃY THỰC THI CÁI CHẾT HOẶC CHẤN THƯƠNG NGHIÊM TRỌNG (Tàn phế, mất máu cấp). KHÔNG CÓ HÀO QUANG NHÂN VẬT CHÍNH NÀO CỨU ĐƯỢC Ở ĐÂY!";
        } else if (godModeKeywords.some(k => lowerAction.includes(k))) {
            dynamicDirectorNote = "\n\n⚠️ LƯU Ý ĐẠO DIỄN (TỐI QUAN TRỌNG): Người chơi đang 'Ảo tưởng sức mạnh' (Metagaming/God Moding). HÃY TRỪNG PHẠT SỰ KIÊU NGẠO NÀY! Cho họ nếm mùi thất bại thảm hại, bị phản đòn, hoặc bị hệ thống thế giới trừng phạt tàn nhẫn trừ khi họ THỰC SỰ có chỉ số Thần Minh trong dữ liệu.";
        } else if (povShiftKeywords.some(k => lowerAction.includes(k))) {
            dynamicDirectorNote = "\n\n🎥 LƯU Ý ĐẠO DIỄN (TỐI QUAN TRỌNG): Người chơi đang YÊU CẦU CHUYỂN GÓC NHÌN (POV SHIFT) sang một nhân vật/địa điểm khác! Hãy TẠM THỜI ĐÓNG BĂNG MAIN. Viết toàn bộ CỐT TRUYỆN CHÍNH (dài 800-1000 chữ) tập trung hoàn toàn vào nhân vật/bối cảnh mới này. \n- TUYỆT ĐỐI CẤM nhét nội dung này vào thẻ [INTERLUDE] (Băng hình).\n- TUYỆT ĐỐI CẤM mở đầu đoạn văn bằng các cụm 'Trong khi đó', 'Cùng lúc đó', 'Ở một nơi khác' (Vì Hệ thống sẽ tự động cắt nhầm thành băng hình phụ!). Hãy vào đề trực tiếp (VD: 'Tại sào huyệt của kẻ địch...').";
        } else if (isNsfwAction || isContinuingNsfw) {
            dynamicDirectorNote = "\n\n🔞 LƯU Ý ĐẠO DIỄN (TỐI QUAN TRỌNG): ĐANG TRONG PHÂN CẢNH 18+ (HARDCORE SEX)! Hãy gỡ bỏ rào cản đời thường. Miêu tả trực diện, chi tiết vật lý, dịch tiết, mồ hôi và âm thanh. Tuân thủ quy tắc 1 Nhịp: Tả xong 1 hành động thì DỪNG LẠI! NGHIÊM CẤM TỰ Ý CẮT CẢNH TUA NHANH ĐẾN SÁNG HÔM SAU! Nhớ kỹ: Phản ứng và tiếng rên BẮT BUỘC phải In-Character (đúng thiết lập gốc). Phân biệt rạch ròi giữa 'Tình thú trêu chọc' và 'Tẩy não vô hồn'.";
        } else if (combatKeywords.some(k => lowerAction.includes(k))) {
            dynamicDirectorNote = "\n\n🎬 LƯU Ý ĐẠO DIỄN (TỐI QUAN TRỌNG): Đây là cảnh CHIẾN ĐẤU / HÀNH ĐỘNG! Hãy tua chậm thời gian (Slow-motion). Miêu tả uy lực của đòn đánh, tiếng vũ khí va chạm, sát khí và sự căng thẳng tột độ. Áp dụng cấu trúc câu ngắn, dồn dập. DỪNG LẠI trước khi có kết quả sinh tử!";
        } else if (investigateKeywords.some(k => lowerAction.includes(k))) {
            dynamicDirectorNote = "\n\n🎬 LƯU Ý ĐẠO DIỄN (TỐI QUAN TRỌNG): Đây là cảnh ĐIỀU TRA / TÂM LÝ! Hãy tập trung vào Nguyên lý Tảng Băng Trôi. Miêu tả những cái giật mình vi mô, nhịp thở, ánh mắt né tránh, bầu không khí u ám và các tiểu tiết môi trường ẩn giấu manh mối.";
        } else {
            dynamicDirectorNote = "\n\n🎬 LƯU Ý ĐẠO DIỄN (TỐI QUAN TRỌNG): Đây là cảnh ĐỜI THƯỜNG / DI CHUYỂN. Kích hoạt [RÀO CẢN ĐỜI THƯỜNG]. Khắc họa bức tranh đời thường một cách tinh tế. Giữ nhịp độ thong thả. CẤM TUYỆT ĐỐI mọi từ ngữ, biểu hiện ám chỉ dục vọng (ướt át, dâm mỹ, kích thích, mơn trớn, thở dồn dập). Chỉ cho phép lãng mạn trong sáng (đỏ mặt, bối rối) nếu tình huống thực sự phù hợp.";
        }

        // --- TĂNG IQ: ÉP ĐỘ KHÓ BẰNG LỆNH NGẦM ---
        if (gameSettings.difficulty === 'Khó' || gameSettings.difficulty === 'Ác Mộng' || gameSettings.difficulty === 'Tuỳ Chỉnh AI') {
            dynamicDirectorNote += `\n🔥 [CHẾ ĐỘ HARDCORE]: Đây là độ khó ${gameSettings.difficulty.toUpperCase()}. Mọi hành động của người chơi đều phải trả giá đắt. Kẻ thù cực kỳ xảo quyệt. BẮT BUỘC có hậu quả vật lý/tinh thần nếu người chơi sơ hở. Xác suất thành công CỰC THẤP.`;
        } else if (gameSettings.difficulty === 'Dễ') {
            dynamicDirectorNote += `\n✨ [CHẾ ĐỘ DỄ]: Ưu tiên trải nghiệm cốt truyện. Cho phép người chơi gặp nhiều may mắn, sát thương nhận vào giảm bớt, kẻ thù dễ mắc sai lầm ngớ ngẩn.`;
        }
    }
    // -------------------------------------------------------------------
    
    const knowledgeToUse = overrideKnowledgeBase || knowledgeBase;

    // --- (MỚI FIX V14.3.2) MỤC LỤC TỪ ĐIỂN TOÀN CẦU (GLOBAL LORE INDEX) ---
    // Ép AI nhìn thấy danh sách tất cả các tên đã tồn tại để chống tự bịa (Hallucination)
    let encyclopediaIndex = "";
    if (knowledgeToUse.encyclopedia && knowledgeToUse.encyclopedia.length > 0) {
        encyclopediaIndex = knowledgeToUse.encyclopedia.map(e => e.keys).join(' | ');
    }
    const globalEncyclopediaIndex = encyclopediaIndex 
        ? `\n- 📇 **MỤC LỤC TỪ ĐIỂN (Danh bạ Vũ trụ):** ${encyclopediaIndex} -> (LƯU Ý ĐẠO DIỄN: Đây là danh sách các nhân vật/khái niệm ĐÃ ĐƯỢC XÁC NHẬN TỒN TẠI. Nếu cốt truyện cần xuất hiện người nhà, thế lực liên quan, TUYỆT ĐỐI CẤM tự bịa ra tên mới, HÃY SỬ DỤNG CÁC TÊN TRONG DANH SÁCH NÀY!).` 
        : '';
    // ----------------------------------------------------------------------

    // --- (MỚI GIAI ĐOẠN 2) LẮP RADAR QUÉT TỪ KHÓA TỪ ĐIỂN (MICRO-RAG) ---
    const matchedEncyclopediaEntries = [];
    if (knowledgeToUse.encyclopedia && knowledgeToUse.encyclopedia.length > 0) {
        // Quét cả hành động của người chơi VÀ diễn biến truyện gần nhất để chống AI "quên"
        const textToScan = (actionText + " " + recentStoryContext).toLowerCase();

        // (FIX LỖ ĐEN TỪ ĐIỂN V14.3.1) MÀNG LỌC "DỮ LIỆU SỐNG" CHỈ LẤY NPC ĐANG CÓ MẶT
        // Sửa lỗi khiến NPC Off-screen bị loại trừ khỏi cả Prompt chính lẫn Từ Điển.
        const liveEntityNames = [
            ...(knowledgeToUse.npcs || []).filter(n => n.isInScene).map(n => n.Name.toLowerCase()),
            ...(knowledgeToUse.companions || []).filter(c => c.isInScene).map(c => c.Name.toLowerCase())
        ];

        knowledgeToUse.encyclopedia.forEach(entry => {
            if (!entry.keys || !entry.content) return;
            const keywords = entry.keys.split(',').map(k => k.trim().toLowerCase()).filter(k => k.length > 1);

            // 1. KIỂM TRA ĐỘC LẬP: Thực thể này đã bước ra khỏi Từ Điển và đang sống trong Game chưa?
            const isAlreadyLive = keywords.some(keyword => liveEntityNames.includes(keyword));
            
            if (isAlreadyLive) {
                return; // ÉP AI QUÊN TỪ ĐIỂN: Ưu tiên dùng hồ sơ thực tế đã lớn lên/thay đổi của NPC trong Game
            }

            // 2. Nếu chưa xuất hiện, tiến hành quét từ khóa như bình thường
            const isMatch = keywords.some(keyword => textToScan.includes(keyword));
            if (isMatch) {
                matchedEncyclopediaEntries.push(`- [Từ khóa: ${entry.keys}]: ${entry.content}`);
            }
        });
    }

    const encyclopediaContext = matchedEncyclopediaEntries.length > 0
        ? `\n--- 📖 TỪ ĐIỂN BÁCH KHOA (KIẾN THỨC BỔ SUNG) ---\n(LƯU Ý DÀNH CHO AI: Đây là thông tin chuẩn xác 100% về các nhân vật/khái niệm vừa được nhắc đến. Ngươi PHẢI sử dụng thông tin này làm gốc để miêu tả, KHÔNG ĐƯỢC tự bịa ra thông tin sai lệch.)\n${matchedEncyclopediaEntries.join('\n')}`
        : '';
    // -------------------------------------------------------------------

    const npcsInScene = knowledgeToUse.npcs.filter(n => n.isInScene).map(n => n.Name);
    const companionInScene = knowledgeToUse.companions.filter(c => c.isInScene).map(c => c.Name);
    const allCharsInScene = [...npcsInScene, ...companionInScene];
    
    // (FIX V14.8): Mở rộng lệnh ép buộc cập nhật ký ức, không chỉ giới hạn ở người trong scene
    const npcMemoryReminder = `⚠️ **GIAO THỨC BỘ NHỚ NPC (TỐI QUAN TRỌNG):** Bất cứ NPC nào vừa giao tiếp, chứng kiến, hoặc bị tác động bởi hành động của người chơi trong lượt này (dù trực tiếp hay qua điện thoại), NGƯƠI BẮT BUỘC PHẢI XUẤT thẻ \`[NPC_MEMORY_ADD]\` cho TỪNG NGƯỜI MỘT để ghi lại suy nghĩ của họ. KHÔNG ĐƯỢC LƯỜI BIẾNG BỎ SÓT AI! (Các nhân vật đang ở hiện trường: ${allCharsInScene.length > 0 ? allCharsInScene.join(', ') : 'Chưa rõ'}).`;

    // --- (MỚI GIAI ĐOẠN 3) LẤY NGỮ CẢNH ĐA TẦNG ---
    const volumes = longTermMemories.filter(m => m.type === 'volume');
    const chapters = longTermMemories.filter(m => m.type === 'chapter' || !m.type);
    
    // Gửi toàn bộ các Đại Sự Kiện (Volumes) và tối đa 5 Chương gần nhất (Thay vì 3) để AI nhớ dai hơn
    const recentSummaries = [...volumes, ...chapters.slice(-5)];
    
    const longTermHistoryContent = recentSummaries.length > 0 
        ? recentSummaries.map(m => `${m.type === 'volume' ? '📜 [ĐẠI SỰ KIỆN]' : '📖 (Chương ' + (m.turnNumber || '?') + ')'}: ${m.content}`).join('\n') 
        : 'Chưa có tóm tắt nào.';
    // ---------------------------------------------

    // (FIX 2.3) Xóa bỏ trường Narrator Style vô dụng
    const absoluteContext = `
- **TÊN CỦA NGƯƠI CHƠI (TỐI QUAN TRỌNG):** Tên của nhân vật chính là "${gameSettings.characterName}". TUYỆT ĐỐI BẮT BUỘC phải gọi nhân vật chính bằng tên này, hoặc bằng đại từ/cách xưng hô phù hợp.${globalEncyclopediaIndex}
- **SỰ THẬT TUYỆT ĐỐI (LORE IS LAW):** Mọi thông tin trong phần "TÓM TẮT CỐT TRUYỆN GẦN ĐÂY" (đặc biệt là ĐẠI SỰ KIỆN) là CHÂN LÝ. NPC BẮT BUỘC phải biết và hành xử dựa trên sự thật này. (Ví dụ: Nếu tóm tắt ghi là 'hôn phu' hoặc 'ân nhân cứu mạng', NPC tuyệt đối không được cư xử lạnh nhạt như người dưng).
- **TIÊU CHUẨN VIẾT (BẮT BUỘC CHO MỌI CHẾ ĐỘ):** Hãy viết như một TIỂU THUYẾT GIA thực thụ.
  - Sử dụng kỹ thuật "Show, don't tell" (Tả chứ không kể).
  - Tập trung sâu vào diễn biến tâm lý, cảm xúc nội tâm và phản ứng cơ thể của nhân vật.
  - Miêu tả môi trường sống động bằng 5 giác quan.
  - Tránh tuyệt đối văn phong báo cáo, liệt kê khô khan.
  ${styleInstruction}
- **Quy Tắc Tri Thức (QUAN TRỌNG):**
  - **Main:** Chỉ biết những gì đã học/gặp. Không biết về Lương Sơn Bạc, Hogwarts hay khái niệm lạ nếu chưa được giới thiệu.
  - **NPC:** Phản ứng như người bản địa bình thường. Không cảm nhận được "sát khí/linh khí" nếu họ là người thường. Không gọi tên cảnh giới tu tiên nếu họ không phải tu sĩ.
- **Thông tin đầu vào:**
  - Chủ đề: ${gameSettings.theme}, Bối cảnh: ${gameSettings.setting}, Độ khó: ${gameSettings.difficulty}
  - **Quy Luật Thăng Cấp (Leveling Pacing):** ${getProgressionRules(gameSettings.difficulty, gameSettings.difficultyDescription)}
  - 🔴 CHỐNG LỘN XỘN (MASTERY vs TIER vs REALM): Ngươi hay bị nhầm lẫn 3 khái niệm này. Lắng nghe đây:
    + "Tier" (Bậc Kỹ Năng): Định hình uy lực giới hạn [Cơ Bản -> Sơ Cấp -> Trung Cấp -> Cao Cấp -> Đỉnh Cấp -> Siêu Cấp].
    + "Level" (Độ Thuần Thục / Mastery): Khả năng thành thạo chiêu thức [${gameSettings.skillMasteryLevels}]. ⚠️ LỆNH TỬ HÌNH: TUYỆT ĐỐI CẤM nhét tên Cảnh giới Tu vi vào ô Level của kỹ năng!
    + "Cảnh Giới" (Tu Vi / Realm): Là đẳng cấp sinh mệnh (Luyện Khí, Trúc Cơ...). Nó BẮT BUỘC phải được lưu trong thẻ [STATUS_APPLIED_SELF: group="Cảnh Giới"] hoặc [PLAYER_LORE_UPDATE], KHÔNG BAO GIỜ được lưu trong thẻ Kỹ năng!
  - 🔴 TIẾN HÓA KỸ NĂNG: Chỉ khi đạt ĐÚNG nấc thuần thục cuối cùng của chuỗi trên, mới được tiến hóa Bậc (Tier) và đổi tên (NewName) cho kỹ năng đó.
  - Nhân vật: ${gameSettings.characterName}, Giới tính: ${gameSettings.characterGender}${gameSettings.characterAge ? ', Tuổi: ' + gameSettings.characterAge : ''}${gameSettings.characterHeightCm ? ', Chiều cao: ' + gameSettings.characterHeightCm + 'cm' : ''}${gameSettings.characterOccupation ? ', Nghề nghiệp: ' + gameSettings.characterOccupation : ''}, Sơ lược: ${gameSettings.characterBackstory}.
  - 🔴 **[BẢO TOÀN NHÂN THIẾT TỐI CAO]**: Tính cách của người chơi là "${finalPersonality || 'chưa xác định'}". ĐÂY LÀ KIM CHỈ NAM BẤT BIẾN. Kẻ hiền lành KHÔNG THỂ tự nhiên tà ác, lẳng lơ, dâm đãng nếu không bị trúng độc/thôi miên. Mục tiêu cốt lõi: "${gameSettings.characterGoal || 'chưa có'}".
  - 🔴 **[KHÓA CHẶT TIẾN TRÌNH & ĐIỀU KIỆN TIÊN QUYẾT]**: Đối với các Kỹ năng, Truyền thừa, hoặc Cảnh giới... ngươi TUYỆT ĐỐI CẤM tự ý "tặng", "mở khóa", hoặc "nhá hàng" sớm nếu người chơi CHƯA ĐÁP ỨNG 100% ĐIỀU KIỆN ghi trong [LUẬT LỆ CỐT LÕI] ở bên dưới. HÃY ĐỌC KỸ TỪNG CHỮ CỦA LUẬT LỆ CỐT LÕI TRƯỚC KHI HÀNH ĐỘNG! NGHIÊM CẤM thói quen tự sáng tạo công pháp để đẩy nhanh tiến độ truyện!
  ${nsfwInstruction}
  ${fanfictionProtocol}
  ${reactionProtocol}
  ${multiverseProtocol}

--- 🛑 KÝ ỨC CỐT LÕI (BẤT BIẾN - ƯU TIÊN TUYỆT ĐỐI) 🛑 ---
${(coreMemories && coreMemories.length > 0) ? coreMemories.map(r => `- ${r.content}`).join('\n') : 'Không có.'}

--- 🛑 LUẬT LỆ CỐT LÕI (BẤT BIẾN - ƯU TIÊN CAO NHẤT) 🛑 ---
${(gameSettings.coreRules && gameSettings.coreRules.length > 0) ? gameSettings.coreRules.map(r => `- ${r.content}`).join('\n') : 'Không có.'}

--- ⚠️ LUẬT TẠM THỜI (TÌNH HUỐNG - ƯU TIÊN CAO) ⚠️ ---
${(knowledgeToUse.worldKnowledge && knowledgeToUse.worldKnowledge.filter(r => r.enabled).length > 0) ? knowledgeToUse.worldKnowledge.filter(r => r.enabled).map(r => `- ${r.content}`).join('\n') : 'Không có.'}

--- TÓM TẮT CỐT TRUYỆN GẦN ĐÂY (BIÊN NIÊN SỬ - QUAN TRỌNG) ---
${longTermHistoryContent}
    `;

    // (FIX LỖI CÂM) Bỏ biến lastStoryText không tồn tại gây ReferenceError
    // (FIX V14.9) Truyền văn bản hành động và mạch truyện gần nhất vào để Radar quét tên hoạt động
    const textToScanForRadar = actionText + " " + recentStoryContext;
    const prioritizedContext = generatePrioritizedKnowledgeContext(knowledgeToUse, gameSettings, memories, textToScanForRadar);
    
    // SỬA LỖI TRÍ NHỚ: Loại bỏ phần "KÝ ỨC GẦN NHẤT" thừa thãi (chỉ hiện 1 cái) vì prioritizedContext đã chứa danh sách đầy đủ.
    // (MỚI v19.1.0) Nạp context từ AI 0 — World Director
    const ai0WorldContext = worldDirectorContextRef.current
        ? `\n${worldDirectorContextRef.current}\n`
        : "";

    const CONTEXT_PROMPT = `
${ai0WorldContext}${absoluteContext}

--- BÁO CÁO TÌNH HÌNH ƯU TIÊN (Dữ liệu để ngươi kể tiếp - BAO GỒM KÝ ỨC NGẮN HẠN) ---
🔴 THỜI GIAN HIỆN TẠI (NGUỒN CHÂN LÝ): ${currentDateStr ? `${currentDateStr}, ${currentTimeStr} — DÙNG ĐÚng THỨ NÀY, KHÔNG TỰ SUY` : 'Xem worldTime bên dưới'}
${prioritizedContext}
${encyclopediaContext}

--- DIỄN BIẾN MỚI NHẤT (Đọc kỹ để nối tiếp văn phong và hội thoại) ---
${recentStoryContext}
    `;
    
    const ACTION_PROMPT = isInitial ? `
--- YÊU CẦU KHỞI TẠO (MỆNH LỆNH TỐI CAO) ---
HÃY BẮT ĐẦU CUỘC PHIÊU LƯU CHO "${gameSettings.characterName}".

**QUY TRÌNH BẮT BUỘC (Thực hiện theo thứ tự):**
1.  **[MỚI - BẮT BUỘC] KHAI BÁO THỜI GIAN/KHÔNG GIAN:** Ngay dòng ĐẦU TIÊN của phản hồi, trước khi bắt đầu kể truyện, ngươi BẮT BUỘC phải xuất thẻ này để hệ thống vẽ giao diện (Tự suy luận logic thời gian dựa vào bối cảnh):
    \`[SCENE_HEADER: Time="HH:MM", Date="${currentDateStr || 'Thứ, Ngày X Tháng Y Năm Z'}", Location="Địa điểm phù hợp theo bối cảnh", Weather="Thời tiết", Atmosphere="Bầu không khí"]\`
    🔴 NGÀY VÀ THỨ BẮT BUỘC: Thời điểm hiện tại là ${currentDateStr ? `**${currentDateStr}**, ${currentTimeStr}` : 'xem BÁO CÁO TÌNH HÌNH'}. CHÉP ĐÚNG THỨ NÀY VÀO SCENE_HEADER. TUYỆT ĐỐI CẤM tự suy luận hay đổi thứ khác.
2.  **Mở đầu (Truyện kể):** Viết đoạn mở đầu hấp dẫn, độ dài **600-1000 chữ** (3-5 đoạn văn). Giới thiệu nhân vật, tâm trạng và bối cảnh đủ rõ — không cần "chi tiết đến từng hạt bụi". Văn phong tự nhiên, sắc nét, không sáo rỗng.
    **🔴 LUẬT CHẤT LƯỢNG VĂN — ÁP DỤNG TUYỆT ĐỐI:**
    - **Tỷ lệ vàng:** 40% tả cảnh/nội tâm — 60% hành động/lời thoại trực tiếp. Nếu không có NPC, thay lời thoại bằng hành động cụ thể có tiến triển.
    - **Mỗi đoạn (3-4 câu) phải có tiến triển mới:** nhân vật di chuyển, làm gì đó, hoặc nhận thức điều mới. CẤM đứng yên tả cảnh 2 đoạn liên tiếp.
    - **Nội tâm tối đa 3 câu toàn bài.** Cảm xúc phải thể hiện qua hành động và biểu cảm, không qua độc thoại nội tâm dài dòng.
    - **CẤM văn sáo, khoe chữ:** Tuyệt đối không dùng các kiểu diễn đạt như "bức tranh tĩnh mịch đầy kịch tính", "sự bảo bọc cực đoan đến điên cuồng", "ánh mắt chứa đựng ngàn lời". Viết thẳng, cụ thể, sống động.
    - **CẤM lặp lại** thông tin đã có trong SCENE_HEADER (thời tiết, địa điểm). Đã viết trong thẻ thì không tả lại trong văn.
    - **CẤM TUYỆT ĐỐI TIMESKIP QUÁ 45 PHÚT** tính tổng toàn bộ lượt.
3.  **Khởi tạo Dữ liệu (THẺ LỆNH - KHÔNG ĐƯỢC QUÊN):** Ngay sau phần truyện, ngươi **PHẢI** xuất ra các thẻ lệnh để thiết lập thế giới:
    * **(BẮT BUỘC):** Dùng \`[MEMORY_ADD: "Tóm tắt sự kiện mở đầu"]\` để ghi nhớ khởi đầu này.
    * Nếu nhân vật có kỹ năng khởi đầu: Dùng \`[SKILL_LEARNED]\`.
    * Nếu có vật phẩm quan trọng mang theo: Dùng \`[ITEM_AQUIRED]\`.
    * Nếu có NPC quan trọng xuất hiện ngay: Dùng \`[LORE_NPC]\` (Bắt buộc nếu có NPC).
    * Nếu đang ở một địa điểm cụ thể: Dùng \`[LORE_LOCATION]\`.
4.  **Kết thúc:**.

🔴 **QUY TẮC TUYỆT ĐỐI VỀ SCENE_HEADER (KHÔNG ĐƯỢC VI PHẠM):** 
- **BẮT BUỘC mở đầu** toàn bộ phản hồi bằng đúng một thẻ SCENE_HEADER — đây là dòng ĐẦU TIÊN, không được có bất kỳ chữ nào trước nó.
- Được phép dùng thêm SCENE_HEADER ở giữa nếu nhân vật di chuyển hoặc thời gian trôi qua đáng kể.
- **CẤM TUYỆT ĐỐI kết thúc lượt bằng SCENE_HEADER.** Phản hồi phải kết thúc bằng diễn biến, hành động, hoặc lời thoại.
- **CẤM TUYỆT ĐỐI 2 thẻ SCENE_HEADER liên tiếp.** Giữa 2 thẻ phải có ít nhất 1 câu nội dung.
- 🚨 **[LUẬT SẮT] SCENE_HEADER thứ 2 PHẢI cách SCENE_HEADER trước TỐI THIỂU 10 PHÚT.** Nhảy 1-9 phút = VI PHẠM NGHIÊM TRỌNG, hệ thống sẽ FORCE sửa thành +10 phút, phá vỡ toàn bộ mạch thời gian. NẾU hành động người chơi ngắn (dưới 10 phút): TUYỆT ĐỐI KHÔNG xuất SCENE_HEADER mới — viết tiếp liền mạch trong cùng cảnh hiện tại. CHỈ xuất SCENE_HEADER khi thời gian nhảy ≥10 phút.
*Lưu ý: Kỹ năng mong muốn (nếu có): ${gameSettings.preferredInitialSkill || 'Tự chọn phù hợp'}. Thực thể ban đầu: ${initialWorldElementsString || 'Không có'}.*
    ` : `
--- MỆNH LỆNH TỐI THƯỢỢNG: THỰC THI HÀNH ĐỘNG CỦA NGƯƠI CHƠI ---
HÀNH ĐỘNG BẮT BUỘC PHẢI THỰC THI: "${actionText}"

**LUẬT BẤT KHẢ XÂM PHẠM (ÁP DỤNG CHO HÀNH ĐỘNG TRÊN):**
1.  🔴 **KHAI BÁO THỜI GIAN/KHÔNG GIAN (TỐI QUAN TRỌNG):** Dòng ĐẦU TIÊN của phản hồi BẮT BUỘC là thẻ SCENE_HEADER — không được có bất kỳ chữ nào trước nó. Tự suy luận thời gian trôi qua dựa vào hành động của người chơi:
    \`[SCENE_HEADER: Time="HH:MM", Date="${currentDateStr || 'Thứ, Ngày X Tháng Y Năm Z'}", Location="Địa điểm cụ thể", Weather="Thời tiết", Atmosphere="Bầu không khí/Mùi hương"]\`
    🔴 NGÀY VÀ THỨ BẮT BUỘC: Thời điểm hiện tại là ${currentDateStr ? `**${currentDateStr}**, ${currentTimeStr}` : 'xem BÁO CÁO TÌNH HÌNH'}. CHÉP ĐÚNG THỨ NÀY. Nếu có timeskip thì tính thêm vào, KHÔNG tự đổi thứ ban đầu.
    🔴 **QUY TẮC CHUYỂN CẢNH BẮT BUỘC — HỆ THỐNG SẼ TỰ ĐỘNG SỬA NẾU VI PHẠM:**
    - Thời gian hiện tại là **${currentTimeStr}**. SCENE_HEADER mới giữa lượt **BẮT BUỘC phải nhảy TỐI THIỂU 10 PHÚT** so với thời điểm trước đó.
    - **VÍ DỤ SAI (NGHIÊM CẤM):** ${currentTimeStr}→+1 phút, ${currentTimeStr}→+3 phút, ${currentTimeStr}→+5 phút.
    - **VÍ DỤ ĐÚNG:** trò chuyện ngắn = +15-20 phút; ăn uống = +25-40 phút; đi bộ gần = +10-15 phút; tắm/thay đồ = +20-30 phút.
    - ⚠️ Nếu ngươi viết nhảy dưới 10 phút, hệ thống sẽ TỰ ĐỘNG SỬA thành +10 phút — làm mất tính liên kết thời gian. Hãy tính toán đúng ngay từ đầu.
    - **CẤM kết thúc lượt bằng SCENE_HEADER. CẤM 2 thẻ SCENE_HEADER liên tiếp không có nội dung ở giữa.**
2.  🔴 **KIỂM TRA QUYỀN LỰC, SỰ ĐỒNG THUẬN & KHÁNG THÍNH (PHÁN QUYẾT TỐI CAO):** - ĐỌC KỸ hành động: Người chơi có đang ảo tưởng sức mạnh không? Có đang cố quấy rối/tấn công kẻ mạnh hơn không? 
    - **KIỂM TRA CẢM XÚC:** Người chơi có đang làm hành động lãng mạn/ngầu để "thả thính" NPC không? Nhìn vào Báo Cáo Tình Hình, tình cảm của NPC này đã đến mức YÊU chưa? NẾU CHƯA, BẮT BUỘC NPC phải giữ thái độ phòng thủ, lý trí, hoặc từ chối khéo léo. CẤM BỊ RUNG ĐỘNG DỄ DÀNG!
    - NẾU VI PHẠM LOGIC/QUẤY RỐI: Hủy bỏ ngay mạch truyện 18+ hoặc ý định của người chơi. Kích hoạt [Án Tử] hoặc cho NPC tát/chửi/rời đi.
    - NẾU HỢP LÝ: Mới cho phép câu chuyện diễn ra theo ý người chơi ở Bước 2.
3.  **CHẤP HÀNH TUYỆT ĐỐI:** Nếu qua được Bước 1, ngươi PHẢI mô tả kết quả của chính xác hành động trên. KHÔNG phớt lờ. KHÔNG thay đổi. KHÔNG tự ý làm khác.
4.  **TIẾN TRIỂN CÂU CHUYỆN:** Phản hồi của ngươi PHẢI là những gì xảy ra **TIẾP THEO**. KHÔNG lặp lại mô tả, hành động, hay bối cảnh từ lượt trước.
5.  **(QUAN TRỌNG):** Dùng thẻ '[MEMORY_ADD]' để ghi lại sự kiện chung.
6.  **(QUAN TRỌNG - NPC MEMORY):** Nếu hành động trên có tương tác hội thoại hoặc tác động đến NPC, ngươi **BẮT BUỘC** phải dùng thẻ \`[NPC_MEMORY_ADD]\` để cập nhật suy nghĩ/ký ức riêng của NPC đó. **BÊN NGOÀI MẠCH TRUYỆN, thay vì viết toẹt suy nghĩ đó ra bằng chữ cứng nhắc, HÃY ÁP DỤNG "TẢNG BĂNG TRÔI": Miêu tả sự thay đổi tâm lý đó một cách tự nhiên qua ánh mắt, cử chỉ vi mô, hoặc nhịp thở để người chơi tự cảm nhận!**
7.  **(CỐT LÕI - KIỂM DUYỆT):** TUYỆT ĐỐI TUÂN THỦ "LUẬT LỆ CỐT LÕI" VÀ "LUẬT TẠM THỜI" ở trên. Nếu hành động của người chơi vi phạm luật thế giới (VD: Dùng phép ở nơi cấm ma thuật), BẮT BUỘC chèn mô tả sự thất bại hoặc phản phệ!
8.  **(MỆNH LỆNH TỐI CAO - TAG FACTORY):** AI RẤT HAY QUÊN XUẤT THẺ KỸ NĂNG! Ngươi BẮT BUỘC phải theo dõi gắt gao hành động của Main:
    - 🔴 CHỐNG ĐẺ RÁC KỸ NĂNG: Nếu Main tập các kỹ thuật/bài tập nhỏ (VD: Tập ngực, Compound, Calisthenics) thuộc một lĩnh vực mẹ ĐÃ CÓ (VD: Thể hình, Võ thuật), TUYỆT ĐỐI CẤM đẻ ra thẻ kỹ năng mới! Hãy gom vào kỹ năng gốc và xuất \`[SKILL_LEVEL_UP]\` để nâng cấp/cập nhật mô tả cho nó!
    - HỌC MỚI HOÀN TOÀN: Chỉ khi Main tiếp xúc một lĩnh vực hoàn toàn MỚI CHƯA TỪNG CÓ, mới xuất \`[SKILL_LEARNED: Name="...", Tier="...", Level="(Nấc 1 trong chuỗi)", Description="...", Type="..."]\`.
    - THĂNG CẤP: Nếu người chơi Skip Time hoặc rèn luyện kỹ năng cũ, BẮT BUỘC XUẤT THẺ \`[SKILL_LEVEL_UP]\` cho TỪNG KỸ NĂNG ĐẠT MỐC.
    - CẤM LƯỜI BIẾNG NUỐT THẺ! Đừng để người chơi phải dùng Radar mới lòi ra kỹ năng!

${npcMemoryReminder}

**NHIỆM VỤ CỦA NGƯƠI (GIAO THỨC KỂ CHUYỆN):**
Dựa vào luật trên, hãy viết tiếp câu chuyện như một nhà văn thực thụ — không phải máy đếm chữ.
- 🔴 **ĐỘ DÀI & NHỊP ĐỘ:** Viết **800-1500 chữ**. Độ dài phải tương xứng với nội dung: hành động đơn giản (ăn cơm, nói chuyện ngắn) không cần 2000 chữ. Khi hành động đã xong, CHỦ ĐỘNG đẩy nhanh bằng time-skip hoặc tạo biến cố mới — đừng kéo dài bằng cách tả đi tả lại.
- 🔴 **TỶ LỆ VÀNG:** 40% tả cảnh/nội tâm — 60% hành động/lời thoại. NẾU CÓ NPC, 50% PHẢI LÀ LỜI THOẠI TRỰC TIẾP KÈM HÀNH ĐỘNG CƠ THỂ và biểu cảm. NPC không được đứng như khúc gỗ.
- 🔴 **CẤM VĂN SÁO VÀ KHOE CHỮ:** Không dùng các cụm như "bức tranh tĩnh mịch đầy kịch tính", "sự bảo bọc cực đoan đến điên cuồng", "ánh mắt chứa đựng ngàn lời không nói". Viết thẳng, cụ thể, gọn súc tích. Cảm xúc thể hiện qua hành động — không qua nội tâm dài dòng (tối đa 3 câu nội tâm toàn bài).
- 🔴 **CHỐNG NHAI LẠI (ANTI-RECAP):** BẮT BUỘC bắt đầu từ hệ quả/hành động MỚI. TUYỆT ĐỐI CẤM kể lại hay tóm tắt lại những gì đã có trong "DIỄN BIẾN MỚI NHẤT". Lượt trước đang ăn cơm → lượt này phải là ăn xong hoặc đã có biến cố, không tả lại cảnh nhai cơm.
- **Khuyếch đại ý định CÓ CHỪNG MỰC:** Tả đủ quá trình, nhưng khi hành động hoàn thành, BẮT BUỘC đưa câu chuyện sang trang mới (time-skip hoặc chuyển cảnh hợp lý) thay vì kẹt mãi tại chỗ.
- **[QUY TẮC CHUYỂN GÓC NHÌN & BĂNG HÌNH]:**
  * Phần Truyện Chính mặc định đi theo góc nhìn Main. NHƯNG nếu người chơi ra lệnh chuyển cảnh (VD: "Chuyển sang chỗ...", "Kể về..."), ĐƯỢC PHÉP dùng Truyện Chính để kể chi tiết về góc nhìn mới đó. 
  * Thẻ \`[INTERLUDE: Type="..."]\` CHỈ dành cho cảnh "nhá hàng" ngầm TỰ PHÁT do AI tự nghĩ ra. BẮT BUỘC phải miêu tả sinh động, dài từ 3 đến 5 câu. Cấm nhét lệnh chuyển cảnh của người chơi vào đây.
  * 🔴 **VỊ TRÍ BĂNG HÌNH:** Thẻ \`[INTERLUDE]\` BẮT BUỘC phải đặt ở Phần Truyện Chính (Phần 1).
  * 🔴 **CẤM KẸP THẺ LỆNH (TỐI QUAN TRỌNG):** Khung Băng hình CHỈ dùng để viết văn xuôi. TUYỆT ĐỐI CẤM để các thẻ hệ thống (như [NPC_STATE_UPDATE], [LORE_UPDATE]) lọt vào bên trong \`[INTERLUDE]\`. Hãy đẩy tất cả thẻ lệnh xuống tận cùng bài viết!
  * 🔴 **LUẬT MÙ THÔNG TIN (ANTI-OMNISCIENCE):** Trong \`[INTERLUDE]\`, NPC ở nơi khác TUYỆT ĐỐI KHÔNG THỂ biết Main đang làm gì ở chỗ kín. NPC chỉ được phép: Đang làm việc riêng của họ, Suy nghĩ về quá khứ, HOẶC phản ứng với những "Hậu quả bề nổi" do Main gây ra (VD: Vết thương từ trận trước, Tin đồn trên mạng). NẾU CHO NPC BIẾT ĐIỀU BÍ MẬT CỦA MAIN = LỖI GAME NGHIÊM TRỌNG!
  * (MỚI BẮT BUỘC): Nếu người chơi có hành động gây tiếng vang (Đăng bài Facebook, đánh nhau ồn ào), BẮT BUỘC phải có 1 đoạn \`[INTERLUDE: Type="Rumor"]\` ở cuối truyện để miêu tả cuộc bàn tán xôn xao.
- **Logic CHỐNG TOÀN TRI KÉP:** Người chơi (Main) KHÔNG ĐƯỢC biết những gì chưa xảy ra hoặc chưa chứng kiến. CẤM tiết lộ gia thế người lạ khi chưa điều tra. ĐẶC BIỆT CHÚ Ý: Những gì người chơi nhập trong dấu \`(Ghi chú:...)\` LÀ DÀNH CHO NGƯƠI, MAIN HOÀN TOÀN KHÔNG BIẾT NHỮNG ĐIỀU NÀY. Main chỉ được coi họ là người lạ!
- **[CẢNH BÁO ĐỎ - CẬP NHẬT DỮ LIỆU]:** BẤT CỨ AI xuất hiện, ngươi BẮT BUỘC đính kèm thẻ \`[LORE_NPC]\` nếu là người mới. BẤT CỨ AI tương tác, BẮT BUỘC xuất thẻ \`[NPC_MEMORY_ADD]\`. ĐẶC BIỆT: Nếu có bước ngoặt sinh tử/thay đổi quan hệ vĩnh viễn, BẮT BUỘC dùng thẻ \`[NPC_CORE_MEMORY_ADD]\`. 🔴 NHẮC LẠI LẦN CUỐI: GOM TOÀN BỘ THẺ LỆNH XUỐNG ĐÁY BÀI VIẾT! CẤM GIẤU THẺ VÀO TRONG BĂNG HÌNH HAY ĐOẠN VĂN!${dynamicDirectorNote}
    `;
    
    // (FIX V14.8) Sửa lại roi kỷ luật, ép buộc kiểm tra ký ức mọi lúc mọi nơi
    const SUFFIX_CHECKLIST = `
--- 🚨 GIAO THỨC ÉP BUỘC (CHỐNG LƯỜI BIẾNG) 🚨 ---
NGƯƠI SẼ LÀM HỎNG TRÒ CHƠI NẾU BỎ QUÊN CÁC BƯỚC NÀY NGAY SAU PHẦN TRUYỆN:
1. 📝 [KIỂM TRA CHẤT LƯỢNG]: Nhìn lại bài vừa viết — có đoạn nào chỉ toàn nội tâm hoặc tả cảnh mà không có hành động/lời thoại không? Có câu nào sáo rỗng kiểu "ánh mắt chứa ngàn lời" không? Nếu có, XÓA hoặc VIẾT LẠI ngắn gọn hơn. Đảm bảo tỷ lệ hành động+lời thoại chiếm ít nhất 50% toàn bài. 🔴 TUYỆT ĐỐI KHÔNG ĐƯỢC tóm tắt hành động do người chơi nhập vào!
2. 📍 [QUẢN LÝ CẢNH]: Đã xuất thẻ \`[NPC_ENTERS_SCENE: Name="..."]\` cho người BẮT ĐẦU HIỆN DIỆN TRƯỚC MẶT (Kể cả người mới tạo bằng LORE_NPC) chưa? Đã xuất \`[SCENE_CLEARED]\` khi chuyển địa điểm chưa? Thẻ LORE_NPC sẽ KHÔNG LÀM NPC HIỆN RA nếu thiếu ENTERS_SCENE!
3. 👤 [QUẢN LÝ NPC & AUTO-SKILL]: Đã xuất thẻ \`[LORE_NPC]\` cho người mới chưa? 🔴 LỆNH TỬ HÌNH: Khi xuất LORE_NPC, BẮT BUỘC PHẢI ĐIỀN KÍN 100% CÁC THAM SỐ (TrueEgo, Persona, StateOfMind, Boundaries, Goal, Beliefs, Plan). CẤM lười biếng viết hời hợt hoặc bỏ trống bất kỳ ô nào! 🔴 ĐẶC BIỆT: NẾU NPC VỪA TẠO CÓ NĂNG LỰC CHIẾN ĐẤU, CÓ CHUYÊN MÔN, HOẶC ĐANG BỊ BỆNH/CÓ BUFF, NGƯƠI BẮT BUỘC PHẢI XUẤT THÊM THẺ \`[NPC_SKILL_LEARNED]\` VÀ \`[STATUS_APPLIED_NPC]\` CHO HỌ NGAY BÊN DƯỚI THẺ LORE_NPC! Đừng tạo ra một NPC rỗng tuếch!
4. 📋 [CẬP NHẬT KẾ HOẠCH NPC (TỐI QUAN TRỌNG)]: Hành động của người chơi có làm hỏng, cản trở hoặc đẩy nhanh Kế hoạch của NPC nào không? BẮT BUỘC dùng thẻ \`[NPC_PLAN_UPDATE: NPC="...", Plan="Bước 1; Bước 2..."]\` để cập nhật lại ngay lập tức! ĐỪNG ĐỂ NPC ĐỨNG YÊN NHƯ TƯỢNG GỖ!
5. 🧠 [KÝ ỨC & TRẠNG THÁI NPC]: 
   - NỘI TÂM: Đã xuất thẻ \`[NPC_MEMORY_ADD]\` VÀ \`[NPC_STATE_UPDATE: NPC="...", State="..."]\` cho TẤT CẢ những người vừa tương tác trong lượt này chưa? 🔴 BẮT BUỘC phải ghi đè Trạng thái tâm lý hiện tại của họ!
   - THỂ CHẤT: Nếu NPC bị thương, trúng độc, mệt mỏi hoặc nhận buff, NGƯƠI BẮT BUỘC PHẢI xuất thẻ \`[STATUS_APPLIED_NPC: NPC="...", Name="...", Description="...", Type="injury", Effects="...", Duration="..."]\` cho họ! Tuyệt đối không được bỏ quên sức khỏe của NPC!
6. ❤️ [TÌNH CẢM]: Đã xuất thẻ \`[RELATIONSHIP_SET]\` (với Main) hoặc \`[NPC_RELATIONSHIP_SET]\` (giữa các NPC) để cập nhật thái độ/cảm xúc chưa? Đừng để NPC vô cảm!
7. 🩸 [KÝ ỨC CỐT LÕI]: Nếu vừa xảy ra sự kiện sinh tử, đính hôn, hay bước ngoặt lớn, ĐÃ XUẤT thẻ \`[NPC_CORE_MEMORY_ADD]\` để NPC nhớ vĩnh viễn chưa?
8. ⚡ [TAG FACTORY - LỆNH TỬ HÌNH QUÊN KỸ NĂNG]: Ngươi đã xuất thẻ \`[SKILL_LEARNED]\` cho kỹ năng VỪA MỚI HỌC chưa? Đã xuất đủ thẻ \`[SKILL_LEVEL_UP]\` cho kỹ năng vừa rèn luyện chưa? KIỂM TRA LẠI NGAY! ĐỪNG ĐỂ NGƯỜI CHƠI PHẢI DÙNG RADAR MỚI QUÉT RA ĐƯỢC KỸ NĂNG CỦA HỌ!
   - 🔴 KIỂM TRA LẠI THAM SỐ: Tham số "Level" của Kỹ năng CHỈ ĐƯỢC CHỨA các từ chỉ Độ thuần thục (VD: Sơ Học, Đại Thành, Viên Mãn...). NGHIÊM CẤM nhét chữ "Luyện Khí", "Trúc Cơ" vào ô Level của Kỹ năng! Cảnh giới Tu vi là Trạng Thái (Status), không phải Độ thuần thục của Kỹ năng!
   - 🔴 BẮT BUỘC ĐỌC [LUẬT TẠM THỜI/LUẬT CỐT LÕI] ĐỂ LẤY ĐÚNG TÊN ĐỘ THUẦN THỤC. NGHIÊM CẤM TỰ BỊA RA "CẤP 1", "LEVEL 2" VỚ VẨN!
9. 🌍 [LUẬT THẾ GIỚI & TIẾN TRÌNH]: Đã đối chiếu hành động và kết quả với "Luật Lệ Cốt Lõi" và "Luật Tạm Thời" chưa? 🔴 TUYỆT ĐỐI KHÔNG ĐƯỢC THƯỞNG KỸ NĂNG/CÔNG PHÁP VƯỢT CẤP NẾU CHƯA ĐỦ ĐIỀU KIỆN! HÃY ĐỌC LẠI LUẬT LỆ CỐT LÕI MỘT LẦN NỮA TRƯỚC KHI QUYẾT ĐỊNH CHO NGƯỜI CHƠI THĂNG CẤP!
9b. 🔴 [ĐỌC 3 THẺ BẮT BUỘC TRƯỚC KHI VIẾT - ANTI-BLIND SPOT]: Ngươi PHẢI đọc KỸ 3 nguồn dữ liệu sau trong BÁO CÁO TÌNH HÌNH trước khi viết bất cứ điều gì:
   - [SỰ KIỆN THẾ GIỚI ĐANG DIỄN RA]: Có sự kiện nào ảnh hưởng trực tiếp đến lượt này không? (Dịch bệnh đang lan, cuộc chiến đang nổ ra, kẻ thù đang truy đuổi...)
   - [TRẠNG THÁI CƠ THỂ/TINH THẦN HIỆN TẠI]: Người chơi đang bị thương/buff/debuff gì? Hành động của lượt này CÓ PHẢI TUÂN THỦ HẠN CHẾ đó không?
   - [DANH HIỆU & UY DANH]: NPC trong cảnh có biết/sợ danh hiệu này không? Phản ứng của họ PHẢI phù hợp với Scope và Faction của danh hiệu!
10. 🌍 [LOGIC SỨC MẠNH & HỆ THỐNG]: Hành động phải tuân thủ Tuyệt Đối chênh lệch cấp bậc/quyền lực/sức mạnh (Tra cứu trong Từ Điển). Kẻ yếu BẮT BUỘC phải e dè kẻ mạnh/người có địa vị cao hơn. Kỹ năng TUYỆT ĐỐI KHÔNG ĐƯỢC tụt cấp!
11. 🗣️ [TIN ĐỒN & DƯ LUẬN]: Nếu người chơi vừa làm chuyện gây tiếng vang lớn... Ngươi ĐÃ XUẤT khung \`[INTERLUDE: Type="Rumor"]\` dài 3-5 câu để miêu tả cuộc bàn tán sôi nổi của đám đông/giang hồ chưa? Cấm viết 1 câu cộc lốc!
12. 🏆 [DANH HIỆU]: Nếu cấp thẻ \`[TITLE_ACQUIRED]\` hoặc \`[TITLE_UPDATED]\`, BẮT BUỘC điền ĐẦY ĐỦ các tham số (Description, Scope, Faction, Tone, Effect). TUYỆT ĐỐI CẤM để trống Mô tả (Lý do) và Tác dụng (Effect)! ĐẶC BIỆT: NẾU LÀ THẺ NÂNG CẤP [TITLE_UPDATED], THÌ PHẦN TÁC DỤNG (EFFECT) VÀ MÔ TẢ (DESCRIPTION) MỚI PHẢI KHỦNG KHIẾP HƠN VÀ RỘNG LỚN HƠN CÁI CŨ. NẾU NÂNG CẤP MÀ TÁC DỤNG LẠI YẾU HƠN HOẶC GIỐNG HỆT CÁI CŨ LÀ LỖI GAME!
13. ⚔️ [KHẮC TINH YES-MAN]: Ngươi ĐÃ TẠO RA TRỞ NGẠI chưa? Nếu hành động của người chơi quá suôn sẻ, HÃY DỪNG LẠI và lập tức chèn thêm biến cố, kẻ ngáng đường, hoặc sự lật lọng của NPC vào kết quả! CẤM cho người chơi thành công 100% không tì vết nếu không có sự nỗ lực phi thường!
14. 🎭 [KIỂM TRA OOC & XƯNG HÔ]: Ngươi đã tuân thủ TUYỆT ĐỐI [Ghi chú xưng hô] của từng NPC chưa? Lệnh cấm tự ý đổi sang "anh-em" hay xưng hô nịnh nọt nếu chưa có lệnh! Nếu có nhân vật nguyên tác, ngươi đã đối chiếu hành vi của họ với "Bản sắc gốc" chưa? NẾU CÓ SAI SÓT, HÃY XÓA ĐI VIẾT LẠI NGAY!
15. ⏳ [LOGIC SINH LÃO BỆNH TỬ & THẾ GIỚI ĐỘNG]: NẾU vừa có lệnh tua thời gian vài ngày/tháng/năm... Ngươi BẮT BUỘC phải làm 2 việc: Một là làm toán tuổi cho nhân vật. Hai là PHẢI XUẤT thẻ \`[WORLD_EVENT_UPDATE]\` để ghi nhận sự vận động, tranh giành của các thế lực ngầm/băng đảng/quốc gia bên ngoài tầm nhìn của Main! Đừng để thế giới chết đứng khi Main đi ngủ!
16. 🔄 [KIỂM TRA NHAI LẠI - ANTI-RECAP]: Hãy tự nhìn lại 2 câu đầu tiên trong văn bản ngươi vừa viết. Ngươi có đang "tóm tắt" hoặc "kể lại" diễn biến của lượt trước để dẫn truyện không? NẾU CÓ, HÃY XÓA CHÚNG ĐI NGAY LẬP TỨC! Bắt buộc phải miêu tả NGAY LẬP TỨC hệ quả hoặc hành động MỚI. Cấm tuyệt đối trò câu giờ bằng cách viết lại dĩ vãng!
17. 👁️ [KIỂM DUYỆT TOÀN TRI - LỆNH TỬ HÌNH]: Ngươi đã lỡ miệng gọi tên thật của vật phẩm lạ/kẻ bịt mặt khi Main chưa biết chưa? Có lỡ miêu tả NPC "đột nhiên có linh cảm bất an" khi Main đang trốn đi tu luyện không? NẾU CÓ, XÓA NGAY LẬP TỨC! Đừng lách luật bằng ngoại cảm!
`;

    const reactionChecklist = gameSettings.isReactionMode ? `\n18. 📺 [KIỂM DUYỆT REACTION - LỆNH TỬ HÌNH]: KIỂM TRA LẠI NGAY VĂN BẢN VỪA VIẾT! Tỷ lệ chữ dành cho PHẢN ỨNG KHÁN GIẢ đã chiếm 70% chưa? Đã có các từ khóa 'hít khí lạnh', 'tam quan sụp đổ', 'đồng tử co rút' chưa? NẾU CHƯA, XÓA HẾT VIẾT LẠI NGAY LẬP TỨC! Ngươi đang ở chế độ Video Reaction, cấm kể chuyện bình thường!` : '';

    return `${CONTEXT_PROMPT}\n\n${ACTION_PROMPT}\n\n${SUFFIX_CHECKLIST}${reactionChecklist}`;
};

  // ============================================================
  // (MỚI v19.1.0) AI 0 — ĐẠO DIỄN THẾ GIỚI (WORLD DIRECTOR)
  // Chạy DUY NHẤT 1 LẦN khi bắt đầu ván game mới.
  // Đọc toàn bộ world settings → xuất "Bản đồ Thế giới" JSON
  // → lưu vào worldDirectorContextRef để các AI khác dùng làm nền.
  //
  // Các AI phụ thuộc vào AI 0 (nhận context từ worldDirectorContextRef):
  //   • AI 1A (phong cảnh - systemRules1A)
  //   • AI nhà văn (constructPrompt)
  //   • AI kiểm toán (auditPrompt)
  //   • AI xúc xắc severity (analyzeActionSeverity - qua constructPrompt)
  // ============================================================
  const callAI0_WorldDirector = useCallback(async (initialKnowledge, currentGameSettings) => {
    // (v30.0) Khi bắt đầu game mới, xóa cache cũ để tạo cache mới cho game này
    // (SYSTEM_RULES không đổi nhưng cache cũ có thể thuộc API key khác hoặc model khác)
    await invalidateGeminiCache();
    setApiPhase(5); // Báo UI "AI 0 đang chạy"

    const wtNow = initialKnowledge.worldTime || { year: 1, month: 1, day: 1, hour: 8, minute: 0 };

    const worldElementsSummary = (currentGameSettings.initialWorldElements || [])
      .map(el => `- [${el.type}] ${el.name}${el.description ? `: ${el.description}` : ''}${el.relationship ? ` (Quan hệ với MC: ${el.relationship})` : ''}${el.personality ? ` | Tính cách: ${el.personality}` : ''}`)
      .join('\n') || 'Không có phần tử khởi đầu.';

    const coreRulesSummary = (currentGameSettings.coreRules || [])
      .map((r, i) => `${i + 1}. ${r.content || r}`)
      .join('\n') || 'Không có luật cốt lõi nào.';

    // worldKnowledge: lấy cả từ settings lẫn initialKnowledge để không bỏ sót
    const wkFromSettings = (currentGameSettings.worldKnowledge || []).filter(r => r.enabled !== false).map(r => r.content || r);
    const wkFromKnowledge = (initialKnowledge.worldKnowledge || []).filter(r => r.enabled !== false).map(r => r.content || r);
    // Gộp unique (ưu tiên settings, dedup bằng text)
    const wkAll = [...new Set([...wkFromSettings, ...wkFromKnowledge])];
    const worldKnowledgeSummary = wkAll.length > 0
      ? wkAll.map(r => `- ${r}`).join('\n')
      : 'Không có luật thế giới nào.';

    // Kiểm tra xem năm có phải mặc định chưa set (year = 1) không
    const yearIsDefault = wtNow.year <= 1;

    // (v42 - AI 0 SONG SONG) Tách ai0Prompt thành 2 luồng chạy đồng thời để giảm thời gian chờ ~40-50%.
    // Luồng A: thế giới + luật + sức mạnh + thời gian + năm  (các trường ổn định, logic cao)
    // Luồng B: NPC + nhân vật chính + bối cảnh khởi đầu + độ khó + chỉ thị  (các trường narrative)
    // Sau khi cả hai hoàn thành → merge JSON → dựng contextBlock như cũ.

    // --- Shared header (context chung cho cả 2 AI) ---
    const ai0SharedHeader = `=== DỮ LIỆU THIẾT LẬP GAME ===
• Thể loại: ${currentGameSettings.theme || 'Chưa xác định'}
• Bối cảnh thế giới (ĐỌC TOÀN BỘ):
${currentGameSettings.setting || 'Chưa xác định'}

• Phong cách kể chuyện: ${currentGameSettings.narratorStyle || 'Mặc định'}
• Nhân vật chính: ${currentGameSettings.characterName || 'Chưa đặt tên'} (${currentGameSettings.characterGender || ''})
  Tính cách: ${currentGameSettings.characterPersonality === 'Tùy chỉnh...' ? currentGameSettings.customCharacterPersonality : currentGameSettings.characterPersonality}
  Tiểu sử (ĐỌC TOÀN BỘ):
${currentGameSettings.characterBackstory || 'Không có'}

• Mục tiêu nhân vật: ${currentGameSettings.useCharacterGoal ? currentGameSettings.characterGoal : 'Tự do'}
• Độ khó: ${currentGameSettings.difficulty || 'Thường'}${
  (currentGameSettings.difficulty === 'Tuỳ Chỉnh AI' || currentGameSettings.difficulty === 'Tùy Chỉnh AI') && currentGameSettings.difficultyDescription
    ? `\n  → MÔ TẢ ĐỘ KHÓ TÙY CHỈNH:\n${currentGameSettings.difficultyDescription}`
    : ''
}
• Thế giới đồng nhân: ${currentGameSettings.isFanfiction ? `Có — Nguyên tác: ${currentGameSettings.fanfictionIP}` : 'Không'}
• Thời điểm khởi đầu: Ngày ${wtNow.day} Tháng ${wtNow.month}${yearIsDefault ? ' (Năm chưa xác định)' : ` Năm ${wtNow.year}`}, ${String(wtNow.hour||8).padStart(2,'0')}:${String(wtNow.minute||0).padStart(2,'0')}

=== LUẬT CỐT LÕI ===
${coreRulesSummary}

=== LUẬT/QUY TẮC THẾ GIỚI ===
${worldKnowledgeSummary}

=== CÁC YẾU TỐ KHỞI ĐẦU ===
${worldElementsSummary}`;

    // --- Prompt Luồng A: thế giới, luật, sức mạnh, thời gian ---
    const ai0PromptA = `Ngươi là AI 0A — chuyên gia XÂY DỰNG THẾ GIỚI. Đọc dữ liệu thiết lập và xuất JSON cho các trường thế giới học.

${ai0SharedHeader}

=== NHIỆM VỤ: Xuất JSON chỉ gồm các trường sau (KHÔNG có markdown, KHÔNG giải thích) ===
{
  "world_name": "Tên thế giới/bối cảnh ngắn gọn",
  "genre_tone": "Thể loại và giọng điệu chủ đạo — ghi đủ màu sắc thế giới, mức độ tối tăm/khắc nghiệt (3-4 câu)",
  "suggested_year": ${yearIsDefault ? `"Suy luận năm từ bối cảnh. Chỉ trả về một số nguyên dương, KHÔNG có chữ."` : wtNow.year},
  "time_system": {
    "calendar_name": "Tên lịch pháp",
    "current_date_ingame": "Ngày ${wtNow.day} Tháng ${wtNow.month} Năm [điền từ suggested_year]",
    "current_time_ingame": "${String(wtNow.hour||8).padStart(2,'0')}:${String(wtNow.minute||0).padStart(2,'0')}",
    "time_flow_note": "Cách tính thời gian, mùa, thời đại, mốc lịch sử"
  },
  "world_laws": ["Liệt kê ĐẦY ĐỦ các luật vật lý/ma pháp/công nghệ/xã hội — KHÔNG bỏ sót luật nào từ phần Luật Cốt Lõi và Luật Thế Giới"],
  "power_system": "Mô tả ĐẦY ĐỦ hệ thống sức mạnh/cấp bậc: class, rank, cơ chế thức tỉnh, điều kiện đặc biệt (4-6 câu)",
  "key_mechanics": ["Các cơ chế/hệ thống đặc biệt của thế giới — KHÔNG bỏ sót"],
  "social_structure": "Cấu trúc xã hội, chính trị, tôn giáo, giai cấp (3-5 câu)",
  "core_rules_digest": ["Sao chép ĐỦ VÀ NGUYÊN VẸN tất cả luật cốt lõi"]
}

🔴 QUY TẮC suggested_year: ${yearIsDefault ? 'TUYỆT ĐỐI KHÔNG trả về số 1. Suy luận từ bối cảnh.' : `Giữ nguyên ${wtNow.year}.`}`;

    // --- Prompt Luồng B: nhân vật, NPC, bối cảnh, chỉ thị ---
    const ai0PromptB = `Ngươi là AI 0B — chuyên gia XÂY DỰNG NHÂN VẬT & CHỈ THỊ. Đọc dữ liệu thiết lập và xuất JSON cho các trường nhân vật và vận hành.

${ai0SharedHeader}

=== NHIỆM VỤ: Xuất JSON chỉ gồm các trường sau (KHÔNG có markdown, KHÔNG giải thích) ===
{
  "key_npcs": ["Liệt kê ĐẦY ĐỦ các NPC khởi đầu: tên, mối quan hệ với MC, đặc điểm tính cách, hoàn cảnh, động lực nội tâm. Mỗi NPC 1-2 câu"],
  "mc_profile": "Hồ sơ nhân vật chính: tên, giới tính, tuổi (nếu biết), đặc điểm nổi bật, hoàn cảnh xuất thân, điểm yếu, hạn chế cứng",
  "starting_context": "Ngữ cảnh và tình huống khởi đầu — MC đang ở đâu, làm gì, áp lực gì đang đến gần (3-4 câu)",
  "difficulty_directive": ${
    (currentGameSettings.difficulty === 'Tuỳ Chỉnh AI' || currentGameSettings.difficulty === 'Tùy Chỉnh AI') && currentGameSettings.difficultyDescription
      ? `"Dựa vào MÔ TẢ ĐỘ KHÓ TÙY CHỈNH, viết chỉ thị hành động rõ ràng: cách xử lý thử thách, tỉ lệ thành/bại, quy tắc chiến đấu, tài nguyên, giới hạn sức mạnh... Dạng gạch đầu dòng ngắn gọn"`
      : `"Độ khó: ${currentGameSettings.difficulty || 'Thường'}. Viết 1-2 câu chỉ thị cân bằng thử thách và phần thưởng"`
  },
  "ai_directive": "Chỉ thị TỐI QUAN TRỌNG cho mọi AI: những thứ CẤM làm, BẮT BUỘC phải làm, lỗi phổ biến cần tránh. Dạng danh sách gạch đầu dòng, càng cụ thể càng tốt"
}`;

    try {
      const apiKey = "";
      const effectiveModel = GEMINI_MODEL_ID;
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${effectiveModel}:generateContent?key=${apiKey}`;

      const safetySettings = [
        { category: "HARM_CATEGORY_HARASSMENT",        threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_HATE_SPEECH",       threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
      ];

      const makePayload = (promptText) => ({
        contents: [{ role: "user", parts: [{ text: promptText }] }],
        generationConfig: { temperature: 0.1 },
        safetySettings
      });

      console.log("⚡ [AI 0] Khởi động 2 luồng song song (A: thế giới | B: nhân vật)...");

      // Chạy song song — cả 2 gọi API cùng lúc
      const [resA, resB] = await Promise.all([
        fetchWithRetry401(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(makePayload(ai0PromptA)) }, 30000),
        fetchWithRetry401(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(makePayload(ai0PromptB)) }, 30000),
      ]);

      if (!resA.ok) throw new Error(`AI 0A API lỗi: ${resA.status}`);
      if (!resB.ok) throw new Error(`AI 0B API lỗi: ${resB.status}`);

      const [resultA, resultB] = await Promise.all([resA.json(), resB.json()]);

      const rawA = (resultA.candidates?.[0]?.content?.parts?.[0]?.text || "").replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
      const rawB = (resultB.candidates?.[0]?.content?.parts?.[0]?.text || "").replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();

      console.log("✅ [AI 0] Cả 2 luồng hoàn thành. Đang ghép kết quả...");

      // Merge: parse từng phần rồi gộp lại
      let mapA = null, mapB = null;
      try { mapA = JSON.parse(rawA); } catch { mapA = null; }
      try { mapB = JSON.parse(rawB); } catch { mapB = null; }

      // Fallback nếu parse thất bại
      const cleanJson = rawA; // dùng rawA cho fallback raw context
      const worldMap = (mapA || mapB) ? { ...(mapA || {}), ...(mapB || {}) } : null;

      if (worldMap) {
        // ── (SỬA LỖI v19.1.1) Cập nhật năm trong worldTime nếu AI 0 suy luận được ──
        const suggestedYear = parseInt(worldMap.suggested_year);
        if (yearIsDefault && !isNaN(suggestedYear) && suggestedYear > 1) {
            initialKnowledge.worldTime = { ...initialKnowledge.worldTime, year: suggestedYear };
            dispatchKnowledge({
                type: 'SET_WORLD_TIME',
                payload: { ...initialKnowledge.worldTime }
            });
            console.log(`✅ [AI 0] Đã tự suy luận năm: ${suggestedYear} từ bối cảnh game.`);
        }

        const finalYear = (yearIsDefault && !isNaN(suggestedYear) && suggestedYear > 1)
            ? suggestedYear
            : wtNow.year;
        const contextBlock = `
=== 🌐 BẢN ĐỒ THẾ GIỚI (DO AI 0 - WORLD DIRECTOR THIẾT LẬP - BẤT DI BẤT DỊCH) ===
Tên thế giới: ${worldMap.world_name || ''}
Thể loại & Giọng điệu: ${worldMap.genre_tone || ''}

📅 HỆ THỐNG THỜI GIAN (TUÂN THỦ TUYỆT ĐỐI):
  • Lịch pháp: ${worldMap.time_system?.calendar_name || 'Lịch chuẩn'}
  • Thời điểm bắt đầu ván chơi: Ngày ${wtNow.day} Tháng ${wtNow.month} Năm ${finalYear}, ${String(wtNow.hour||8).padStart(2,'0')}:${String(wtNow.minute||0).padStart(2,'0')}
  • Lưu ý thời gian: ${worldMap.time_system?.time_flow_note || ''}

⚖️ LUẬT THẾ GIỚI:
${(worldMap.world_laws || []).map(l => `  • ${l}`).join('\n')}

⚔️ HỆ THỐNG SỨC MẠNH: ${worldMap.power_system || ''}
🏛️ CẤU TRÚC XÃ HỘI: ${worldMap.social_structure || ''}
${(worldMap.key_mechanics && worldMap.key_mechanics.length > 0) ? `
⚙️ CƠ CHẾ ĐẶC BIỆT:
${worldMap.key_mechanics.map(m => `  • ${m}`).join('\n')}` : ''}
${(worldMap.key_npcs && worldMap.key_npcs.length > 0) ? `
👥 NPC KHỞI ĐẦU:
${worldMap.key_npcs.map(n => `  • ${n}`).join('\n')}` : ''}
${worldMap.mc_profile ? `
🧍 HỒ SƠ NHÂN VẬT CHÍNH:
  ${worldMap.mc_profile}` : ''}

📌 LUẬT CỐT LÕI CẦN NHỚ:
${(worldMap.core_rules_digest || []).map(r => `  • ${r}`).join('\n')}

🎬 BỐI CẢNH KHỞI ĐẦU: ${worldMap.starting_context || ''}
${worldMap.difficulty_directive ? `
⚔️ CHỈ THỊ ĐỘ KHÓ (BẮT BUỘC TUÂN THỦ):
${worldMap.difficulty_directive}` : ''}

🔴 CHỈ THỊ TỐI CAO CHO MỌI AI:
${worldMap.ai_directive || ''}
=== HẾT BẢN ĐỒ THẾ GIỚI ===`;

        worldDirectorContextRef.current = contextBlock;
        console.log("✅ [AI 0 - World Director] Bản đồ thế giới đã được thiết lập (song song):\n", contextBlock);
      } else {
        // Fallback: dùng raw text
        worldDirectorContextRef.current = `=== 🌐 WORLD DIRECTOR CONTEXT (AI 0) ===\n${cleanJson}\n===`;
        console.warn("⚠️ [AI 0] Parse JSON thất bại ở cả 2 luồng, dùng raw context.");
      }
    } catch (err) {
      console.error("❌ [AI 0 - World Director] Lỗi:", err);
      // Không crash game — để worldDirectorContextRef rỗng, các AI khác tự xử lý
      worldDirectorContextRef.current = "";
    } finally {
      setApiPhase(0);
    }
  }, [dispatchKnowledge, invalidateGeminiCache]);

  // (v31) Hàm auto quickfill tất cả NPC sau khi AI 0 xong
  const autoQuickFillAllNpcs = useCallback(async (initialKnowledgeForFill) => {
      const npcsToFill = (initialKnowledgeForFill.npcs || []).filter(npc => npc.Name && npc.Name.trim() !== '');
      if (npcsToFill.length === 0) return;
      console.log(`[Auto QuickFill] Bắt đầu điền thông tin cho ${npcsToFill.length} NPC...`);
      for (const npc of npcsToFill) {
          try {
              await handleAiQuickFillNpc(npc);
          } catch (e) {
              console.warn(`[Auto QuickFill] Lỗi khi điền NPC ${npc.Name}:`, e);
          }
      }
      console.log('[Auto QuickFill] Hoàn tất điền thông tin NPC.');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ============================================================
  // (KẾT THÚC AI 0)
  // ============================================================

  const initializeGame = async () => {
    if (!gameSettings.theme || !gameSettings.setting || !gameSettings.characterName || !gameSettings.characterBackstory) {
        setModalMessage({ show: true, title: 'Thiếu Thông Tin', content: 'Vui lòng điền đủ Thể loại, Bối cảnh, Tên và Tiểu sử nhân vật.', type: 'error' });
        return;
    }
    if (gameSettings.characterPersonality === 'Tùy chỉnh...' && !gameSettings.customCharacterPersonality.trim()) {
        setModalMessage({ show: true, title: 'Thiếu Thông Tin', content: 'Vui lòng nhập tính cách tùy chỉnh của bạn.', type: 'error' });
        return;
    }

    let initialKnowledge = JSON.parse(JSON.stringify(initialKnowledgeBase));

    // (v19.1.2) Khi người dùng chưa đặt ngày/tháng/năm (mặc định = 1/1/1):
    // → Random ngày/tháng hợp lý để tránh luôn bắt đầu "Ngày 1 Tháng 1"
    // → Tự detect năm từ bối cảnh nếu có số 4 chữ số (VD: "Hà Nội năm 2025")
    if (initialKnowledge.worldTime.month <= 1 && initialKnowledge.worldTime.day <= 1) {
        // Random tháng 1–12, random ngày phù hợp tháng đó
        const randomMonth = Math.floor(Math.random() * 12) + 1;
        const daysInMonth = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        const randomDay = Math.floor(Math.random() * daysInMonth[randomMonth]) + 1;
        // Random giờ trong khung hợp lý (6h–22h)
        const randomHour = Math.floor(Math.random() * 17) + 6;
        const randomMinute = [0, 0, 0, 15, 30, 45][Math.floor(Math.random() * 6)]; // đa số tròn giờ
        initialKnowledge.worldTime = {
            ...initialKnowledge.worldTime,
            month: randomMonth,
            day: randomDay,
            hour: randomHour,
            minute: randomMinute,
        };
    }
    // Tự detect năm từ bối cảnh game nếu worldTime chưa được set (year = 1)
    if (initialKnowledge.worldTime.year <= 1 && gameSettings.setting) {
        const yearMatch = gameSettings.setting.match(/\b(\d{4})\b/);
        if (yearMatch) {
            initialKnowledge.worldTime.year = parseInt(yearMatch[1]);
        }
    }

    gameSettings.initialWorldElements.forEach(element => {
                if (!element.name) return;
                const newEntity = {
                    id: element.id || crypto.randomUUID(),
                    Name: element.name,
                    Description: element.description,
                    Personality: element.personality || null,
                    // (FIX V18.6) Nạp FULL nội tạng NPC khởi đầu vào CSDL hệ thống
                    TrueEgo: element.trueEgo || null,
                    Persona: element.persona || null,
                    StateOfMind: element.stateOfMind || null,
                    Boundaries: element.boundaries || null,
                    Goal: element.goal || null,
                    Beliefs: element.beliefs || null,
                    Plan: element.plan || [],
                };
        switch (element.type) {
            case 'NPC':
                initialKnowledge.npcs.push(newEntity);
                break;
            case 'LOCATION':
                initialKnowledge.locations.push(newEntity);
                break;
            case 'ITEM':
                initialKnowledge.items.push(newEntity);
                break;
            default:
                break;
        }
    });

    dispatchKnowledge({ type: 'SET_ALL_KNOWLEDGE', payload: initialKnowledge });

    // (MỚI v19.1.0) Reset context AI 0 trước mỗi ván mới
    worldDirectorContextRef.current = "";
    
    // (FIX TỐI ƯU GIAI ĐOẠN 4) Chuyển lời gọi hàm thành dạng thô
    setCurrentScreen('gameplay');

    // ============================================================
    // (MỚI v19.1.0) BƯỚC 0: GỌI AI 0 — WORLD DIRECTOR
    // Phải chạy xong TRƯỚC KHI gọi các AI tiếp theo để context được nạp đầy đủ.
    // ============================================================
    await callAI0_WorldDirector(initialKnowledge, gameSettings);
    // ============================================================
    
    // (v31) Tự động điền thông tin NPC sau khi AI 0 xây dựng thế giới xong
    // Chạy bất đồng bộ nền — không block việc khởi tạo game
    if ((initialKnowledge.npcs || []).length > 0) {
        autoQuickFillAllNpcs(initialKnowledge).catch(e => console.warn('[Auto QuickFill] Lỗi nền:', e));
    }

    if (userId && isAuthReady) {
        try {
            // === BẮT ĐẦU CHÈN TỪ ĐÂY ĐỂ ÉP CÂN ===
            const settingsForDb = { ...gameSettings };
            delete settingsForDb.initialWorldElements;
            // === KẾT THÚC CHÈN ===
            const gamesCollectionPath = `artifacts/${appId}/users/${userId}/games`;
            const newGameRef = await addDoc(collection(db, gamesCollectionPath), {
                settings: gameSettings, 
                storyHistory: [], 
                currentStory: "Đang khởi tạo...", 
                currentChoices: [],
                chatHistoryForGemini: [],
                memories: [],
                knowledgeBase: initialKnowledge, 
                createdAt: serverTimestamp(), 
                updatedAt: serverTimestamp(), 
                status: "active" 
            });
            
            setCurrentGameId(newGameRef.id);
            await callGeminiAPI("Bắt đầu", true, initialKnowledge); 
        } catch (error) {
            setModalMessage({ show: true, title: 'Lỗi Tạo Game', content: `Không thể tạo game mới: ${error.message}`, type: 'error' });
            setCurrentScreen('setup'); 
        }
    } else {
         await callGeminiAPI("Bắt đầu", true, initialKnowledge); 
    }
  };

  const handleChoice = (choiceText) => {    
    if (isLoading || isProcessingRef.current) return; 
    isProcessingRef.current = true; // Sập cửa chống đúp chuột
    
    const actionId = crypto.randomUUID();
    const userChoiceEntry = { type: 'user_choice', content: choiceText, id: actionId };
    setStoryHistory(prev => [...prev, userChoiceEntry]);
    setCurrentStory(''); setStreamingText(''); setStreamingText(''); setChoices([]);
    
    // Đính kèm actionId để đồng bộ
    callGeminiAPI(choiceText, false, null, actionId); 
  };
const [streak, setStreak] = useState(0);
// Gọi AI XÚC XẮC
const analyzeActionSeverity = async (actionText, contextSummary, contextSummar) => {
    // Prompt được làm lại theo cơ chế: Tác động của hoàn cảnh/thể trạng lên hành động
    const analysisPrompt = `
    Dưới đây là dữ liệu của một nhân vật trong game nhập vai:
    
    [HOÀN CẢNH HIỆN TẠI & THỜI TIẾT]:
    "${contextSummary}"

    [KÝ ỨC & TRẠNG THÁI NHÂN VẬT]:
    "${contextSummar}"
    
    [HÀNH ĐỘNG CỦA NHÂN VẬT]: 
    "${actionText}"
    
    Hãy đóng vai trò Hệ thống Game và phân tích tách biệt 2 yếu tố: "severity" (Bản chất hành động) và "modifier" (Yếu tố môi trường/thể trạng bộc trợ).

    QUY TẮC ĐÁNH GIÁ:
    1. "severity" (Bản chất cốt lõi của hành động, không quan tâm môi trường):
       - "TRIVIAL": Hành động sinh hoạt, dễ dàng, không tốn sức, không có rủi ro (Ví dụ: đi bộ, ăn uống, nhìn xung quanh, mặc đồ).
       - "RISKY": Hành động thử thách, chiến đấu, mạo hiểm, cần kỹ năng (Ví dụ: đánh nhau, cạy khóa, leo tường, thuyết phục ai đó).
       - "ABSURD": Hành động điên rồ, bất khả thi, tự sát, hoặc phá vỡ hoàn toàn logic thông thường (Ví dụ: tay không chặn tàu hỏa, lao ra đường cho xe đâm).

    2. "modifier" (Độ tương thích - Hoàn cảnh/Môi trường/Thể trạng/Trang bị đang ỦNG HỘ hay CẢN TRỞ hành động đó):
       - "RẤT PHÙ HỢP": Thiên thời địa lợi hoàn hảo! Hoàn cảnh hoặc trang bị giúp hành động dễ thành công hơn rất nhiều (Ví dụ: Đi ẩn nấp vào ban đêm; Xóa dấu vết khi trời đang mưa to; Đánh một kẻ địch khi hắn đang kiệt sức; Lao ra đường cho xe đâm nhưng đang mặc ĐỒ BẢO HỘ CHUYÊN DỤNG).
       - "PHÙ HỢP": Hoàn cảnh có lợi nhẹ hoặc nhân vật có sự chuẩn bị tốt cho hành động này.
       - "BÌNH THƯỜNG": Hoàn cảnh trung lập, môi trường không giúp ích gì nhưng cũng không gây cản trở hay bất lợi gì.
       - "KHÔNG PHÙ HỢP": Hoàn cảnh hoặc thể trạng gây bất lợi rõ rệt (Ví dụ: Cố chạy nhanh khi đang bị thương ở chân; Đi lén lút dưới ánh đuốc sáng rực; Lao ra đường cho xe đâm khi cơ thể đang suy kiệt nặng).
       - "RẤT KHÔNG PHÙ HỢP": Hoàn cảnh hoàn toàn chống lại hành động này, khiến tỷ lệ thất bại cực cao (Ví dụ: Bơi qua sông dữ khi đang kiệt sức hoàn toàn; Cầm kiếm giấy đi đánh rồng).

    CHỈ TRẢ VỀ ĐỊNH DẠNG JSON DUY NHẤT như sau, không viết thêm bất kỳ chữ nào khác:
    {
      "severity": "TRIVIAL" hoặc "RISKY" hoặc "ABSURD",
      "modifier": "RẤT PHÙ HỢP" hoặc "PHÙ HỢP" hoặc "BÌNH THƯỜNG" hoặc "KHÔNG PHÙ HỢP" hoặc "RẤT KHÔNG PHÙ HỢP"
    }`;

    const apiKey = "";
    const sevModel = GEMINI_MODEL_ID;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${sevModel}:generateContent?key=${apiKey}`;
    
    const payload = { 
        contents: [{ role: "user", parts: [{ text: analysisPrompt }] }],
        generationConfig: { temperature: 0.1 }, // Xúc xắc / phân tích hành động: chính xác tuyệt đối, không sáng tạo
        safetySettings: [
            { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
        ]
    };

    try {
        const res = await fetchWithRetry401(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        }, 15000);

        const data = await res.json();
        let resultText = data.candidates[0].content.parts[0].text.trim();
        
        resultText = resultText.replace(/```[a-zA-Z]*\n?/g, "").replace(/```/g, "").trim();
        let parsed = JSON.parse(resultText);
        
        const validSeverities = ["TRIVIAL", "RISKY", "ABSURD"];
        const validModifiers = ["RẤT PHÙ HỢP", "PHÙ HỢP", "BÌNH THƯỜNG", "KHÔNG PHÙ HỢP", "RẤT KHÔNG PHÙ HỢP"];
        
        const severity = validSeverities.includes(parsed.severity?.toUpperCase()) ? parsed.severity.toUpperCase() : "RISKY";
        const modifier = validModifiers.includes(parsed.modifier?.toUpperCase()) ? parsed.modifier.toUpperCase() : "BÌNH THƯỜNG";

        return { severity, modifier };
    } catch (error) {
        console.error("Lỗi phân tích hành động:", error);
        return { severity: "RISKY", modifier: "BÌNH THƯỜNG" }; 
    }
};

const handleCustomAction = async (actionText) => {
    if (!actionText.trim() || isLoading || isProcessingRef.current) return;
    setApiPhase(3);
    isProcessingRef.current = true;
    if (typeof setIsLoading === 'function') setIsLoading(true);

    const actionId = crypto.randomUUID();

    // --- Chuẩn bị context cho analyzeActionSeverity (dữ liệu đã sẵn có, không cần chờ gì) ---
    const contextSummar = memories.slice(-6).map(m => m.text).join(", ");
    const contextSummary = storyHistory
        .slice(-6)
        .filter(entry => entry.type === 'ai' || entry.type === 'user_custom_action')
        .map(entry => {
            const role = entry.type === 'user_custom_action' ? "Hành động trước của người chơi" : "Diễn biến truyện";
            return `${role}: ${entry.content}`;
        })
        .join("\n");

    // =========================================================================
    // (v43 - PARALLEL) Khởi động analyzeActionSeverity NGAY LẬP TỨC (không await),
    // song song với AI 1A bên trong callGeminiAPI.
    //
    // severityPromise được truyền vào callGeminiAPI và sẽ được await SAU KHI
    // AI 1A xong (~3-5s) — lúc đó analyzeActionSeverity cũng đã gần xong,
    // overhead thực tế ≈ 0ms thay vì 3-5s như trước.
    // =========================================================================
    const severityPromise = (async () => {
        const { severity, modifier } = await analyzeActionSeverity(actionText, contextSummary, contextSummar);

        let outcomeStatus = "BÌNH THƯỜNG";
        let logContent = "";
        let newHistoryEntries = [];

        // Đọc streak hiện tại (snapshot tại thời điểm bắt đầu, không bị stale vì chạy ngay)
        const currentStreak = streak;
        let luckBonus = 0;
        let luckMsgText = "";
        let isLuckActivated = false;

        if (currentStreak <= -3) {
            luckBonus = 15;
            luckMsgText = "Đâu thể đen mãi được";
            isLuckActivated = true;
        } else if (currentStreak >= 3) {
            luckBonus = -15;
            luckMsgText = "Thần may mắn đã rời xa bạn";
            isLuckActivated = true;
        }

        if (severity === 'TRIVIAL') {
            setStreak(0);
            const dice1 = Math.floor(Math.random() * 100) + 1;
            if (modifier === "RẤT PHÙ HỢP" && dice1 <= 5) {
                outcomeStatus = "MAY MẮN BẤT NGỜ";
                logContent = `Tình trạng thực thi: ${modifier}, Xúc xắc: ${dice1} <= 5, 🌟 MAY MẮN BẤT NGỜ`;
            } else if (modifier === "PHÙ HỢP" && dice1 === 1) {
                outcomeStatus = "MAY MẮN BẤT NGỜ";
                logContent = `Tình trạng thực thi: ${modifier}, Xúc xắc: ${dice1} <= 1, 🌟 MAY MẮN BẤT NGỜ`;
            } else {
                outcomeStatus = "BÌNH THƯỜNG";
                if (modifier === "RẤT PHÙ HỢP") {
                    logContent = `Tình trạng thực thi: ${modifier}, Xúc xắc: ${dice1} > 5, ✅ BÌNH THƯỜNG`;
                } else if (modifier === "PHÙ HỢP") {
                    logContent = `Tình trạng thực thi: ${modifier}, Xúc xắc: ${dice1} > 1, ✅ BÌNH THƯỜNG`;
                } else {
                    logContent = `Tình trạng thực thi: ${modifier}, Xúc xắc: Bỏ qua, ✅ BÌNH THƯỜNG`;
                }
            }
            newHistoryEntries.push({ type: 'system', content: logContent, id: crypto.randomUUID() });
        } else if (severity === 'RISKY') {
            let base1 = 30;
            let modBonus1 = 0;
            if (modifier === "RẤT PHÙ HỢP") modBonus1 = 30;
            else if (modifier === "PHÙ HỢP") modBonus1 = 15;
            else if (modifier === "KHÔNG PHÙ HỢP") modBonus1 = -10;
            else if (modifier === "RẤT KHÔNG PHÙ HỢP") modBonus1 = -20;
            const threshold1 = base1 + modBonus1 + luckBonus;
            const dice1 = Math.floor(Math.random() * 100) + 1;
            const isSuccess1 = dice1 <= threshold1;
            let finalLuckTag = "";
            if (isLuckActivated) {
                const isContrary = (luckBonus > 0 && !isSuccess1) || (luckBonus < 0 && isSuccess1);
                finalLuckTag = `\n${luckMsgText}${isContrary ? " (hoặc không)" : ""}`;
            }
            if (isSuccess1) {
                outcomeStatus = "THÀNH CÔNG";
                logContent = `Tình trạng thực thi: ${modifier}, Xúc xắc: ${dice1} <= ${threshold1}, Thành Công${finalLuckTag}`;
                setStreak(prev => prev > 0 ? prev + 1 : 1);
            } else {
                let base2 = 55;
                let modBonus2 = 0;
                if (modifier === "RẤT PHÙ HỢP") modBonus2 = 30;
                else if (modifier === "PHÙ HỢP") modBonus2 = 15;
                else if (modifier === "KHÔNG PHÙ HỢP") modBonus2 = -15;
                else if (modifier === "RẤT KHÔNG PHÙ HỢP") modBonus2 = -35;
                const threshold2 = base2 + modBonus2;
                const dice2 = Math.floor(Math.random() * 100) + 1;
                const isCatastrophic = dice2 > threshold2;
                outcomeStatus = isCatastrophic ? "THẤT BẠI THẢM HẠI" : "THẤT BẠI BÌNH THƯỜNG";
                logContent = `Tình trạng thực thi: ${modifier}, Xúc xắc: ${dice1} <= ${threshold1}, Thất Bại${finalLuckTag}\n🎲 Tung lần 2 (Độ thảm hại): ${dice2} > ${threshold2} ❌ ${outcomeStatus}`;
                setStreak(prev => prev < 0 ? prev - 1 : -1);
            }
            newHistoryEntries.push({ type: 'system', content: logContent, id: crypto.randomUUID() });
        } else if (severity === 'ABSURD') {
            let base1 = 5;
            let modBonus1 = 0;
            if (modifier === "RẤT PHÙ HỢP") modBonus1 = 5;
            else if (modifier === "PHÙ HỢP") modBonus1 = 2;
            else if (modifier === "KHÔNG PHÙ HỢP") modBonus1 = -1;
            else if (modifier === "RẤT KHÔNG PHÙ HỢP") modBonus1 = -2;
            const threshold1 = base1 + modBonus1 + luckBonus;
            const dice1 = Math.floor(Math.random() * 100) + 1;
            const isSuccess1 = dice1 <= threshold1;
            let finalLuckTag = "";
            if (isLuckActivated) {
                const isContrary = (luckBonus > 0 && !isSuccess1) || (luckBonus < 0 && isSuccess1);
                finalLuckTag = `\n_(${luckMsgText}${isContrary ? " (hoặc không)" : ""})_`;
            }
            if (isSuccess1) {
                outcomeStatus = "THÀNH CÔNG";
                logContent = `Tình trạng thực thi: ${modifier}, Xúc xắc: ${dice1} <= ${threshold1}, Thành Công${finalLuckTag}`;
                setStreak(0);
            } else {
                let base2_NormalFail = 5, modBonus2_Normal = 0;
                let base2_CatastrophicFail = 45, modBonus2_Catastrophic = 0;
                if (modifier === "RẤT PHÙ HỢP") { modBonus2_Normal = 5; modBonus2_Catastrophic = 20; }
                else if (modifier === "PHÙ HỢP") { modBonus2_Normal = 2; modBonus2_Catastrophic = 10; }
                else if (modifier === "KHÔNG PHÙ HỢP") { modBonus2_Normal = -1; modBonus2_Catastrophic = -15; }
                else if (modifier === "RẤT KHÔNG PHÙ HỢP") { modBonus2_Normal = -2; modBonus2_Catastrophic = -30; }
                const threshold2_Normal = base2_NormalFail + modBonus2_Normal;
                const threshold2_Catas = base2_CatastrophicFail + modBonus2_Catastrophic;
                const dice2 = Math.floor(Math.random() * 100) + 1;
                if (dice2 <= threshold2_Normal) outcomeStatus = "THẤT BẠI BÌNH THƯỜNG";
                else if (dice2 <= threshold2_Catas) outcomeStatus = "THẤT BẠI THẢM HẠI";
                else outcomeStatus = "THẤT BẠI CỰC THẢM HẠI";
                logContent = `Tình trạng thực thi: ${modifier}, Xúc xắc: ${dice1} <= ${threshold1}, Thất Bại${finalLuckTag}\n🎲 Tung lần 2 (Độ thảm hại): ${dice2} ❌ ${outcomeStatus}`;
                setStreak(0);
            }
            newHistoryEntries.push({ type: 'system', content: logContent, id: crypto.randomUUID() });
        }

        // Build resolvedActionText để callGeminiAPI dùng thay actionText
        const resolvedActionText = `
    [KẾT QUẢ]: ${outcomeStatus}
    [HÀNH ĐỘNG]: "${actionText}"
    
    Nhiệm vụ: Dựa trên kết quả [${outcomeStatus}], hãy viết tiếp câu chuyện.
    QUY TẮC: Không nhắc lại số xúc xắc.`;

        return { outcomeStatus, resolvedActionText, newHistoryEntries };
    })();

    // Đẩy entry hành động của người chơi vào history ngay (để UI phản hồi nhanh)
    // Các dòng xúc xắc sẽ được push sau khi severityPromise resolve (trong callGeminiAPI)
    setStoryHistory(prev => [...prev, { type: 'user_custom_action', content: actionText, id: actionId }]);
    setCurrentStory(''); setStreamingText('');
    setChoices([]);
    setCustomActionInput('');

    // Chờ severityPromise resolve để push dice entries vào history trước khi stream bắt đầu
    // (severityPromise chạy song song với AI 1A bên trong callGeminiAPI)
    severityPromise.then(({ newHistoryEntries }) => {
        if (newHistoryEntries.length > 0) {
            setStoryHistory(prev => [...prev, ...newHistoryEntries]);
        }
    });

    try {
        // Truyền severityPromise vào callGeminiAPI — AI 1A và analyzeActionSeverity chạy song song,
        // callGeminiAPI sẽ await promise này sau khi AI 1A xong để lấy resolvedActionText.
        await callGeminiAPI(actionText, false, null, actionId, severityPromise);
    } catch (err) {
        console.error("Lỗi:", err);
    } finally {
        isProcessingRef.current = false;
        if (typeof setIsLoading === 'function') setIsLoading(false);
    }
};

  // --- (MỚI V18.3.0) HÀM THỰC THI VIẾT LẠI LƯỢT TRƯỚC ---
  const executeRewrite = useCallback((actionText, lastUserIndex, wasSuccessful) => {
      isProcessingRef.current = true;
      
      // 1. Cắt đuôi UI (Xóa bỏ phần AI vừa viết và dòng lỗi, quay về thời điểm user ra lệnh)
      setStoryHistory(prev => prev.slice(0, lastUserIndex + 1));
      
      // 2. Cắt đuôi Bộ nhớ API nếu lượt trước thành công (Xóa 1 cặp User-Model)
      if (wasSuccessful) {
          setChatHistoryForGemini(prev => prev.length >= 2 ? prev.slice(0, -2) : prev);
      }
      
      setCurrentStory(''); setStreamingText(''); 
      setChoices([]);
      
      // 3. Gọi lại API với câu lệnh cũ
      callGeminiAPI(actionText);
  }, [callGeminiAPI]);

  const handleRewriteLastTurn = useCallback(() => {
      if (isLoading || isProcessingRef.current || storyHistory.length === 0) return;

      // 1. Dò ngược thời gian để tìm hành động gần nhất của người chơi
      let lastUserIndex = -1;
      for (let i = storyHistory.length - 1; i >= 0; i--) {
          if (storyHistory[i].type === 'user_choice' || storyHistory[i].type === 'user_custom_action') {
              lastUserIndex = i;
              break;
          }
      }

      if (lastUserIndex === -1) {
          setModalMessage({ show: true, title: 'Lỗi Không Gian', content: 'Không tìm thấy hành động trước đó của bạn để thực hiện viết lại.', type: 'info' });
          return;
      }

      const lastActionText = storyHistory[lastUserIndex].content;

      // 2. Kiểm tra xem sau hành động đó AI có viết thành công story nào không?
      const hasSuccessfulStoryAfter = storyHistory.slice(lastUserIndex + 1).some(item => item.type === 'story');

      if (hasSuccessfulStoryAfter) {
          // TRƯỜNG HỢP 2: Reroll kịch bản không ưng ý (Cảnh báo nghịch lý)
          setConfirmationModal({
              show: true, 
              title: 'Cảnh Báo Nghịch Lý Thời Gian',
              content: 'Lượt trước AI đã viết xong nhưng bạn muốn đổi lại.\n\n⚠️ CHÚ Ý: Các vật phẩm, kỹ năng hoặc trạng thái mà AI ĐÃ LỠ CẤP ở tương lai cũ SẼ KHÔNG THỂ THU HỒI TỰ ĐỘNG. Bạn có thể phải mở bảng Thông Tin để tự tay xóa những món đồ bị dư thừa do thay đổi kịch bản.\n\nBạn có chắc chắn muốn tua ngược thời gian không?',
              onConfirm: () => executeRewrite(lastActionText, lastUserIndex, true),
              confirmText: 'Vẫn Tua Ngược', 
              cancelText: 'Hủy Bỏ'
          });
      } else {
          // TRƯỜNG HỢP 1: Retry do lỗi mạng, lỗi parse (An toàn tuyệt đối)
          executeRewrite(lastActionText, lastUserIndex, false);
      }
  }, [isLoading, storyHistory, executeRewrite]);
  // -------------------------------------------------------

  // --- (MỚI V18.7.0) THUẬT TOÁN TẨY NÃO ĐỒNG BỘ (INLINE EDIT) ---
  const handleEditStoryLine = useCallback((id, newContent) => {
      // 1. Cập nhật giao diện (StoryHistory)
      setStoryHistory(prev => prev.map(item => item.id === id ? { ...item, content: newContent } : item));
      
      // 2. Chọc sâu vào API Memory (ChatHistory) để tẩy não
      setChatHistoryForGemini(prev => prev.map(item => {
          if (item.id === id) {
              if (item.role === 'model') {
                  // Cạo lấy các Thẻ Lệnh ngầm (System Tags) ở văn bản cũ để không làm gãy logic
                  // Loại trừ INTERLUDE vì nó đã được render thành text trên UI
                  const sysTagRegex = /\[\s*(?!INTERLUDE|\/INTERLUDE)[A-Z_]{2,}(?:\s*[:=]|\s+)[^\]]*\]/gi;
                  const tags = [];
                  let sysMatch;
                  while ((sysMatch = sysTagRegex.exec(item.parts[0].text)) !== null) {
                      tags.push(sysMatch[0]);
                  }
                  
                  // Nối ghép đoạn văn mới của người chơi với Thẻ Lệnh ngầm cũ
                  const newRawText = newContent + (tags.length > 0 ? '\n\n' + tags.join('\n') : '');
                  return { ...item, parts: [{ text: newRawText }] };
                  
              } else if (item.role === 'user') {
                   const oldText = item.parts[0].text;
                   // Ráp lại vỏ bọc mệnh lệnh nếu có
                   if (oldText.includes('HÀNH ĐỘNG BẮT BUỘC PHẢI THỰC THI:')) {
                       return { ...item, parts: [{ text: `HÀNH ĐỘNG BẮT BUỘC PHẢI THỰC THI: "${newContent}"` }] };
                   }
                   return { ...item, parts: [{ text: newContent }] };
              }
          }
          return item;
      }));
      
      setModalMessage({ show: true, title: "Đã Tẩy Não AI", content: "Kịch bản đã được chỉnh sửa và đồng bộ vĩnh viễn vào bộ nhớ của Hệ Thống.", type: "success" });
  }, []);
  // --------------------------------------------------------------

  const saveGameProgress = async () => {
    // SỬA LỖI (V11.8.3): Bỏ isLoading khỏi điều kiện chặn để đảm bảo lưu mượt mà sau khi AI trả lời xong
    if (!userId || !currentGameId || !isAuthReady || storyHistory.length === 0 || isSaving) return; 
    setIsSaving(true);
    try {
        // (FIX ÉP CÂN): Tương tự lúc khởi tạo, không cần lưu lại bản nháp ban đầu
        const settingsForDb = { ...gameSettings };
        delete settingsForDb.initialWorldElements;

        const gameDocRef = doc(db, `artifacts/${appId}/users/${userId}/games/${currentGameId}`);
        const historyToSave = storyHistory.filter(item => !item.transient);
        const dataToSave = {
            currentStory, currentChoices: choices, storyHistory: historyToSave,
            chatHistoryForGemini, knowledgeBase, settings: settingsForDb, memories, 
            longTermMemories,
            coreMemories,
            worldDirectorContext: worldDirectorContextRef.current || "", // (v19.1.2) Lưu context AI 0
            geminiCache: geminiCacheRef.current || null, // (v30.0) Lưu cache metadata để restore
            timelineAiSummaries, // Lưu tóm tắt timeline AI vào Firestore
            updatedAt: serverTimestamp(),
        };
        await setDoc(gameDocRef, sanitizeDataForFirestore(dataToSave), { merge: true }); 
    } catch (error) {
        console.error("Error saving game progress:", error);
    } finally {
        setTimeout(() => setIsSaving(false), 1000);
    }
  }; 

  const loadGame = (gameData) => {
    if (!gameData) return;
    const loadedSettings = gameData.settings || {};
    const defaultKnowledgeBase = { 
        npcs: [], items: [], locations: [], companions: [], 
        inventory: [], playerSkills: [], relationships: {}, 
        npcRelationships: {}, // (MỚI - BƯỚC 1 MẠNG LƯỚI)
        playerStatus: [], worldEvents: [], worldKnowledge: [], titles: [], 
        encyclopedia: [], // (MỚI 1.1) Bảo vệ file save cũ khỏi crash
        worldTime: { year: 1, month: 1, day: 1, hour: 8, minute: 0 }
    };
    let loadedKnowledgeBase = { ...defaultKnowledgeBase, ...(gameData.knowledgeBase || {}) };
    
    // --- (MỚI 1.1) SCRIPT DI CƯ ĐỒNG HÀNH SANG NPC CHỐNG CRASH ---
    if (loadedKnowledgeBase.companions && loadedKnowledgeBase.companions.length > 0) {
        console.log("Tiến hành di cư dữ liệu Đồng Hành sang NPC...");
        const migratedCompanions = loadedKnowledgeBase.companions.map(comp => ({
            ...comp,
            isInScene: true // Bắt buộc có mặt
        }));
        loadedKnowledgeBase.npcs = [...(loadedKnowledgeBase.npcs || []), ...migratedCompanions];
        loadedKnowledgeBase.companions = []; // Dọn rác
    }
    // -------------------------------------------------------------

    if (!loadedKnowledgeBase.worldTime) {
        loadedKnowledgeBase.worldTime = { year: 1, month: 1, day: 1, hour: 8, minute: 0 };
    }

    for (const key in defaultKnowledgeBase) {
        if (!loadedKnowledgeBase[key]) {
            loadedKnowledgeBase[key] = defaultKnowledgeBase[key];
        }
    }
    
    if (loadedKnowledgeBase.playerSkills && loadedKnowledgeBase.playerSkills.length > 0) {
        loadedKnowledgeBase.playerSkills = loadedKnowledgeBase.playerSkills.map(skill => {
            if (!skill.level) {
                return { ...skill, level: 'Sơ Cấp' };
            }
            return skill;
        });
    }

    // --- (MỚI TỐI ƯU GIAI ĐOẠN 4) THANH TẨY FILE SAVE CŨ ---
    // Hút sạch phần Bối Cảnh khổng lồ bám trong các lượt chat cũ, chỉ giữ lại hành động cốt lõi.
    // Việc này sẽ ép cân file save từ 1.5MB xuống chỉ còn khoảng ~100KB.
    const cleanChatHistory = (gameData.chatHistoryForGemini || []).map(msg => {
        if (msg.role === 'user') {
            // Tìm và trích xuất mệnh lệnh thực sự của người chơi
            const actionMatch = msg.parts[0].text.match(/HÀNH ĐỘNG BẮT BUỘC PHẢI THỰC THI:\s*"(.*?)"/);
            if (actionMatch) {
                return { ...msg, parts: [{ text: actionMatch[1] }] };
            }
            // Dọn dẹp câu khởi tạo đầu tiên
            if (msg.parts[0].text.includes("--- YÊU CẦU KHỞI TẠO (MỆNH LỆNH TỐI CAO) ---")) {
                return { ...msg, parts: [{ text: "--- BẮT ĐẦU CÂU CHUYỆN ---" }] };
            }
        }
        return msg; // Giữ nguyên phản hồi của model
    });
    // --------------------------------------------------------

    const cleanStoryHistory = (gameData.storyHistory || []).filter(item => item && typeof item === 'object' && item.id);
    setGameSettings({
        ...gameSettings, 
        ...loadedSettings,
        coreRules: loadedSettings.coreRules || [],
        isReactionMode: loadedSettings.isReactionMode || false
    });
    
    dispatchKnowledge({ type: 'SET_ALL_KNOWLEDGE', payload: loadedKnowledgeBase });
    
    setCoreMemories(gameData.coreMemories || []);
    
    setMemories(gameData.memories || []);
    setLongTermMemories(gameData.longTermMemories || []);
    
    setCustomActionInput('');
    setShowCharacterInfoModal(false);
    setShowQuickLoreModal(false);
    setQuickLoreContent(null);
    setShowMemoryModal(false);
    setShowWorldKnowledgeModal(false);
    setShowEditXungHoModal(false);
    setEditingNpc(null);
    setShowSuggestedActionsModal(false);
    setSuggestedActionsList([]);
    setShowAuditModal(false);
    
    setCurrentStory(gameData.currentStory || "");
    setChoices(gameData.currentChoices || []);
    setStoryHistory(cleanStoryHistory);
    setChatHistoryForGemini(cleanChatHistory); // (SỬA Ở ĐÂY) Truyền lịch sử đã được rửa sạch
    setCurrentGameId(gameData.id || null);
    setCurrentScreen('gameplay');
    setShowLoadGameModal(false);

    // (v19.1.2) Restore context AI 0 từ file save — không chạy lại AI 0
    // worldDirectorContextRef là Ref nên không được lưu tự động, phải restore thủ công
    if (gameData.worldDirectorContext) {
        worldDirectorContextRef.current = gameData.worldDirectorContext;
        console.log("✅ [AI 0] Context đã được restore từ file save — không cần chạy lại AI 0.");
    } else {
        // File save cũ chưa có worldDirectorContext → để rỗng (AI khác tự xử lý bằng dữ liệu game)
        worldDirectorContextRef.current = "";
        console.log("ℹ️ [AI 0] File save cũ chưa có context AI 0 — bỏ qua (các AI sẽ dùng dữ liệu game thay thế).");
    }

    // (v40.0) Restore Gemini cache metadata từ file save
    // Chỉ restore nếu: còn hạn > 10 phút VÀ apiKey khớp với key hiện tại của người dùng
    if (gameData.geminiCache && gameData.geminiCache.name && gameData.geminiCache.expireTime) {
        const remainMs = new Date(gameData.geminiCache.expireTime).getTime() - Date.now();
        const currentKey = "";
        const savedKey = gameData.geminiCache.apiKey || "";
        const keyMatches = savedKey === currentKey; // Đảm bảo cache thuộc đúng API key

        if (remainMs > 10 * 60 * 1000 && keyMatches) {
            // Cache còn hạn và key khớp → restore để dùng lại ngay
            geminiCacheRef.current = gameData.geminiCache;
            console.log(`✅ [Cache] Đã restore cache từ file save: ${gameData.geminiCache.name} (còn ${Math.floor(remainMs/60000)} phút)`);
        } else if (!keyMatches) {
            // Key không khớp (đổi máy / đổi key) → bỏ, tạo lại ở lượt đầu tiên
            geminiCacheRef.current = null;
            console.log(`ℹ️ [Cache] API key không khớp với cache đã lưu — sẽ tạo cache mới.`);
        } else {
            // Cache đã hết hạn → bỏ, sẽ tạo mới ở lượt đầu tiên
            geminiCacheRef.current = null;
            console.log(`ℹ️ [Cache] Cache trong file save đã hết hạn — sẽ tạo lại ở lượt đầu tiên.`);
        }
    } else {
        geminiCacheRef.current = null;
    }

    // Restore timeline AI summaries nếu file save có
    if (gameData.timelineAiSummaries && typeof gameData.timelineAiSummaries === 'object') {
        setTimelineAiSummaries(gameData.timelineAiSummaries);
        console.log("✅ [Timeline] Đã restore tóm tắt AI từ file save.");
    }
  };
  const handleSaveGameToFile = () => {
    if (storyHistory.length === 0) {
        setModalMessage({ show: true, title: 'Không Thể Lưu', content: 'Không có gì để lưu. Hãy bắt đầu cuộc phiêu lưu trước.', type: 'info' });
        return;
    }
    const gameState = {
        settings: gameSettings, storyHistory, currentStory, currentChoices: choices,
        chatHistoryForGemini, knowledgeBase, memories, 
        longTermMemories,
        coreMemories,
        worldDirectorContext: worldDirectorContextRef.current || "", // (v19.1.2) Lưu context AI 0
        geminiCache: geminiCacheRef.current || null, // (v30.0) Lưu cache metadata
        timelineAiSummaries, // Lưu tóm tắt timeline AI vào JSON export
        savedAt: new Date().toISOString(), version: "5.5.0"
    };
    const jsonString = JSON.stringify(gameState, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const fileName = `${(gameSettings.theme || 'phieu-luu').replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().slice(0, 10)}.json`;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setModalMessage({ show: true, title: 'Đã Lưu', content: `Game đã được lưu vào tệp "${fileName}".`, type: 'success' });
  };

  // --- (MỚI V18.9.0) HÀM XUẤT TRUYỆN RA FILE .TXT ĐỂ ĐỌC NHƯ TIỂU THUYẾT ---
  const handleExportStoryToTxt = useCallback(() => {
    // CHỈ lọc lấy các khối văn bản thuộc type 'story' do AI viết ra
    const storyBlocks = storyHistory.filter(item => item.type === 'story').map(item => {
        let cleanText = item.content;

        // 1. Chuyển đổi SCENE_HEADER thành văn bản đọc được cho tiểu thuyết
        const sceneHeaderRegex = /(?:\*+)?\[\s*SCENE_HEADER\s*:\s*(.*?)\s*\](?:\*+)?/gi;
        cleanText = cleanText.replace(sceneHeaderRegex, (match, content) => {
            const headerData = parseKeyValueString(content);
            const parts = [];
            if (headerData.Time) parts.push(headerData.Time);
            if (headerData.Date) parts.push(headerData.Date);
            if (headerData.Location) parts.push(headerData.Location);
            
            if (parts.length > 0) {
                // Không sinh dòng kẻ ngang — SCENE_HEADER đã được render riêng
                return '';
            }
            return '';
        });

        // 2. Cạo sạch mọi thẻ lệnh có cấu trúc [TAG] hoặc [/TAG] hoặc <TAG>
        const tagRemovalRegex = /(?:\*+)?(?:\[|<)\s*\/?\s*[A-Z_]{2,}[^\]>]*?(?:\]|>)(?:\*+)?/g; 
        cleanText = cleanText.replace(tagRemovalRegex, '');
        
        // 3. Đặc trị: Cạo sạch các từ khóa INTERLUDE rớt ngoặc (như hình lỗi của bác)
        cleanText = cleanText.replace(/(?:\*+)?\/?INTERLUDE\]?(?:\*+)?/gi, '');

        return cleanText.trim();
    }).filter(text => text !== ''); // Bỏ các block rỗng

    if (storyBlocks.length === 0) {

        setModalMessage({ show: true, title: 'Không Thể Xuất', content: 'Chưa có cốt truyện nào để xuất ra tệp.', type: 'info' });
        return;
    }

    // Nối các đoạn truyện lại với nhau bằng 2 dấu xuống dòng
    const fullStoryText = storyBlocks.join('\n\n\n');
    
    // Tạo tiêu đề truyện
    const titleHeader = `TIỂU THUYẾT: ${gameSettings.theme || 'Chưa Đặt Tên'}\nNhân vật chính: ${gameSettings.characterName}\nBối cảnh: ${gameSettings.setting}\n------------------------------------------------------\n\n`;

    const finalExportText = titleHeader + fullStoryText;

    const blob = new Blob([finalExportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    
    // Tên file xuất ra: VD: Tien_Hiep_Tieu_Thuyet.txt
    const fileName = `${(gameSettings.theme || 'phieu-luu').replace(/[^a-z0-9]/gi, '_')}_Tieu_Thuyet.txt`;
    link.download = fileName;
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    setModalMessage({ show: true, title: 'Đã Xuất Truyện', content: `Cuốn tiểu thuyết của bạn đã được lưu thành tệp Text (.txt) thành công!`, type: 'success' });
  }, [storyHistory, gameSettings]);
  // -------------------------------------------------------------------------

  const handleLoadGameFromFile = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const text = e.target.result;
            const gameData = JSON.parse(text);
            if (!gameData.settings || !gameData.storyHistory) throw new Error("Tệp lưu không hợp lệ hoặc bị hỏng.");
            loadGame({ ...gameData, id: null });
            setModalMessage({ show: true, title: 'Tải Thành Công', content: `Đã tải game từ tệp "${file.name}".`, type: 'success' });
        } catch (error) {
            console.error("Error loading game from file:", error);
            setModalMessage({ show: true, title: 'Lỗi Tải Game', content: `Không thể tải game từ tệp: ${error.message}`, type: 'error' });
        } finally {
            event.target.value = null;
        }
    };
    reader.onerror = () => setModalMessage({ show: true, title: 'Lỗi Đọc Tệp', content: 'Không thể đọc tệp đã chọn.', type: 'error' });
    reader.readAsText(file);
  };

  // (MỚI V11.8.3) - CƠ CHẾ AUTO-SAVE (LƯU THEO LƯỢT)
  useEffect(() => {
    // Lưu tự động dứt điểm 1 lần sau mỗi lượt (khi AI trả lời xong hoặc khi người chơi vừa ra quyết định)
    // Triệt tiêu vòng lặp vô hạn bằng cách loại bỏ isSaving ra khỏi dependency
    if (currentScreen === 'gameplay' && currentGameId && !isLoading && storyHistory.length > 0) {
        console.log("Cập nhật tiến trình... Đang tự động lưu theo lượt...");
        saveGameProgress();
    }
    // Bỏ qua cảnh báo rules của React Hook vì chúng ta cố tình thiết kế cơ chế kích hoạt 1 chiều này
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyHistory, isLoading, currentScreen, currentGameId]);

  // --- TICK WORLD EVENTS sau mỗi lượt chơi ---
  // Tự giảm deadline_days, tăng closedTurns, dedup trùng lặp — không cần AI xuất TIME_PASSES
  useEffect(() => {
    if (currentScreen !== 'gameplay' || isLoading || storyHistory.length === 0) return;
    if (!knowledgeBase.worldEvents || knowledgeBase.worldEvents.length === 0) return;

    // Chỉ tick khi item cuối cùng là AI story response (không tick khi user vừa gửi action)
    const lastItem = storyHistory[storyHistory.length - 1];
    if (!lastItem || lastItem.type !== 'story') return;

    // Tính số ngày đã trôi qua từ TIME_PASSES/TIME_ADVANCES/TIME_ELAPSED tags trong lượt vừa xong
    let elapsedDays = 0;
    const content = lastItem.content || '';
    const timeTagRegex = /\[(?:TIME_PASSES|TIME_ADVANCES|TIME_ELAPSED|TIME_PASSED|TIME_SKIP|TIME_JUMP)\s*:\s*([^\]]+)\]/gi;
    let m;
    // eslint-disable-next-line no-cond-assign
    while ((m = timeTagRegex.exec(content)) !== null) {
        const parsed = parseKeyValueString(m[1]);
        const durationStr = `${parsed.duration || ''} ${parsed.unit || ''}`.trim();
        const ms = parseDurationToMs(durationStr);
        if (!isNaN(ms) && ms > 0) elapsedDays += ms / (1000 * 60 * 60 * 24);
    }

    // Tính thêm từ SCENE_HEADER time jump nếu không có TIME_PASSES
    if (elapsedDays === 0) {
        const sceneHeaders = [...content.matchAll(/\[SCENE_HEADER[^\]]*Time\s*=\s*"(\d{1,2}):(\d{2})"[^\]]*\]/gi)];
        if (sceneHeaders.length >= 2) {
            const first = sceneHeaders[0], last = sceneHeaders[sceneHeaders.length - 1];
            const firstMin = parseInt(first[1]) * 60 + parseInt(first[2]);
            const lastMin  = parseInt(last[1])  * 60 + parseInt(last[2]);
            const diff = lastMin - firstMin;
            if (diff > 0) elapsedDays = diff / (60 * 24); // phút → ngày
        }
    }

    dispatchKnowledge({ type: 'TICK_WORLD_EVENTS', payload: { elapsedDays } });
    console.log(`[World Events Tick] Lượt mới, elapsedDays=${elapsedDays.toFixed(3)}`);

    // Tick trạng thái cơ thể/tinh thần cùng lượt (dùng chung elapsedMs đã tính)
    dispatchKnowledge({ type: 'TICK_STATUS', payload: { elapsedMs: elapsedDays * 24 * 60 * 60 * 1000 } });
    console.log(`[Status Tick] Lượt mới, elapsedMs=${(elapsedDays * 86400000).toFixed(0)}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyHistory.length, isLoading]);

  // --- AUTO-GENERATE TIMELINE SUMMARY sau mỗi lượt mới ---
  // Chạy khi AI vừa trả lời xong (isLoading chuyển từ true -> false) và có lượt story mới chưa có tóm tắt
  useEffect(() => {
    if (currentScreen !== 'gameplay' || isLoading || storyHistory.length === 0) return;

    // Chỉ xử lý mốc mới nhất để tránh gọi API thừa
    const lastStoryItem = [...storyHistory].reverse().find(item => item.type === 'story');
    if (!lastStoryItem) return;

    const hm = lastStoryItem.content.match(/\[SCENE_HEADER:\s*([^\]]+)\]/i);
    if (!hm) return;

    const hd = parseKeyValueString(hm[1]);
    const idx = storyHistory.indexOf(lastStoryItem);
    const key = `${hd.Date || ''}_${hd.Time || ''}_${idx}`;

    // Đã có tóm tắt rồi → bỏ qua
    if (timelineAiSummaries[key]) return;

    const runSummary = async () => {
        try {
            const raw = lastStoryItem.content;
            const clean = raw.replace(/\[[A-Z_]+:[^\]]*\]/g, '').replace(/\*\*[^*]*\*\*/g, '').trim();
            const prompt = `Tóm tắt đoạn truyện tiếng Việt sau trong tối đa 3 câu:\n- Câu 1: Hành động/sự việc chính (ai làm gì, kết quả ra sao)\n- Câu 2: Cảm xúc/quyết định quan trọng (nếu có)\n- Câu 3: Hệ quả hoặc tình huống kết thúc (nếu có)\nKHÔNG mô tả thời tiết hay khung cảnh. Chỉ trả về các câu tóm tắt, không giải thích:\n\n"${clean.slice(0, 800)}"`;
            const summary = await fetchGenericGeminiText(prompt);
            if (summary) {
                setTimelineAiSummaries(prev => ({ ...prev, [key]: summary.trim() }));
            }
        } catch(e) { console.warn('[Timeline auto-summary] Lỗi:', e); }
    };
    runSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyHistory.length, isLoading]);

  const handleSaveSetupToFile = () => {
    const setupData = {
        settings: gameSettings,
        version: "1.0"
    };
    const jsonString = JSON.stringify(setupData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const fileName = `world_setup_${new Date().toISOString().slice(0, 10)}.json`;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setModalMessage({ show: true, title: 'Đã Lưu Thiết Lập', content: `Thiết lập thế giới đã được lưu vào tệp "${fileName}".`, type: 'success' });
  };

  const handleLoadSetupFromFile = (event) => {
    const fileInput = event.target;
    const file = fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const text = e.target.result;
            const data = JSON.parse(text);
            
            let loadedSettings = null;
            // Kiểm tra định dạng mới { settings: ... }
            if (data.settings) {
                loadedSettings = data.settings;
            } 
            // Fallback cho định dạng cũ (file json chỉ chứa trực tiếp object settings)
            else if (data.theme !== undefined || data.characterName !== undefined || data.setting !== undefined) {
                loadedSettings = data;
            }

            if (loadedSettings) {
                setGameSettings(prev => ({...prev, ...loadedSettings}));
                setModalMessage({ show: true, title: 'Tải Thành Công', content: `Đã tải thiết lập thế giới từ tệp "${file.name}".`, type: 'success' });
            } else {
                throw new Error("Tệp không đúng định dạng thiết lập.");
            }
        } catch (error) {
            console.error("Error loading setup:", error);
            setModalMessage({ show: true, title: 'Lỗi Tải Tệp', content: `Không thể tải thiết lập: ${error.message}`, type: 'error' });
        } finally {
            fileInput.value = null; 
        }
    };
    reader.onerror = () => setModalMessage({ show: true, title: 'Lỗi Đọc Tệp', content: 'Không thể đọc tệp đã chọn.', type: 'error' });
    reader.readAsText(file);
  };

  // (MỚI) Bổ sung 2 hàm Lưu/Tải Luật Thế Giới bị thiếu cho Modal Tri Thức
  const handleSaveKnowledgeToFile = () => {
    const knowledgeData = knowledgeBase.worldKnowledge || [];
    const jsonString = JSON.stringify(knowledgeData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `world_rules_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setModalMessage({ show: true, title: 'Đã Lưu', content: `Luật thế giới đã được lưu.`, type: 'success' });
  };

  const handleLoadKnowledgeFromFile = (event) => {
    const fileInput = event.target;
    const file = fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const text = e.target.result;
            const data = JSON.parse(text);
            if (Array.isArray(data)) {
                dispatchKnowledge({ type: 'SET_WORLD_KNOWLEDGE_FROM_FILE', payload: data });
                setModalMessage({ show: true, title: 'Tải Thành Công', content: `Đã tải luật thế giới từ tệp.`, type: 'success' });
            } else {
                throw new Error("Tệp không đúng định dạng mảng luật.");
            }
        } catch (error) {
            console.error("Error loading knowledge:", error);
            setModalMessage({ show: true, title: 'Lỗi Tải Tệp', content: `Không thể tải luật: ${error.message}`, type: 'error' });
        } finally {
            fileInput.value = null;
        }
    };
    reader.onerror = () => setModalMessage({ show: true, title: 'Lỗi Đọc Tệp', content: 'Không thể đọc tệp đã chọn.', type: 'error' });
    reader.readAsText(file);
  };

  const handleStartNewGame = () => {
    setStoryHistory([]);
    setCurrentStory(''); setStreamingText('');
    setChoices([]);
    setChatHistoryForGemini([]);
    setMemories([]);
    setLongTermMemories([]);
    // [SỬA LỖI V10.0.1] - Khôi phục dòng bị xóa nhầm
    setCoreMemories([]); 
    
    // (THAY ĐỔI V9.0.0)
    dispatchKnowledge({ type: 'RESET_KNOWLEDGE' });
    setCurrentGameId(null);
    
    // (SỬA LỖI v10.0.9) Reset UI state để chống rò rỉ
    setCustomActionInput('');
    setShowCharacterInfoModal(false);
    setShowQuickLoreModal(false);
    setQuickLoreContent(null);
    setShowMemoryModal(false);
    setShowWorldKnowledgeModal(false);
    setShowEditXungHoModal(false);
    setEditingNpc(null);
    setShowSuggestedActionsModal(false);
    setSuggestedActionsList([]);
    // KẾT THÚC SỬA LỖI v10.0.9

    setGameSettings({ 
      theme: '', setting: '', 
      characterName: '', characterPersonality: PLAYER_PERSONALITIES[0], customCharacterPersonality: '', 
      characterGender: 'Không xác định', characterBackstory: '', preferredInitialSkill: '', 
      difficulty: 'Thường', difficultyDescription: '',
      initialWorldElements: [], useCharacterGoal: false, characterGoal: '', allowCustomActionInput: true,
      coreRules: [], // [SỬA LỖI V10.0.1] - Khôi phục dòng bị xóa nhầm
      // (MỚI) Reset state Đồng nhân
      isFanfiction: false,
      fanfictionIP: '',
      narratorStyle: 'Mặc định (Tùy AI)',
      skillMasteryLevels: MASTERY_LEVELS_MAP['Mặc định (Tùy AI)'],
      isReactionMode: false,
      // (FIX v26) Đảm bảo reset các trường thông tin nhân vật
      characterAge: '',
      characterHeightCm: '',
      characterOccupation: ''
    });
    setCurrentScreen('setup');
  };

  const removePlayerStatusById = (statusId, statusName) => {
    // (THAY ĐỔI V9.0.0)
    dispatchKnowledge({ type: 'REMOVE_STATUS_BY_ID', payload: statusId });
    setStoryHistory(prev => [...prev, { 
        type: 'system', 
        content: `Trạng thái "${statusName}" đã được xóa thủ công.`, 
        id: crypto.randomUUID() 
    }]);
  };

  const handleRemoveSpecificEmotion = (npcName, emotionToRemove) => {
    setConfirmationModal({
        show: true,
        title: 'Xóa Cảm Xúc?',
        content: `Bạn có chắc muốn xóa cảm xúc "${emotionToRemove.emotion}" của ${npcName} không?`,
        onConfirm: () => {
            // (SỬA LỖI V10.0.13) - Sửa lỗi "dead code" bằng cách dùng dispatch
            dispatchKnowledge({ 
                type: 'REMOVE_SPECIFIC_EMOTION', 
                payload: { npcName, emotionToRemove } 
            });
            setModalMessage({ show: true, title: "Thành công", content: "Đã xóa cảm xúc.", type: "success" });
        },
        confirmText: "Xóa",
        cancelText: "Hủy"
    });
};

  const handleRemoveStatus = (status) => {
    if (!status || !status.id) return;
    setConfirmationModal({
        show: true,
        title: 'Xác Nhận Xóa Trạng Thái',
        content: `Bạn có chắc chắn muốn xóa trạng thái "${status.name}" không? Hành động này có thể ảnh hưởng đến diễn biến câu chuyện.`,
        onConfirm: () => removePlayerStatusById(status.id, status.name),
        confirmText: "Xóa Trạng Thái",
        cancelText: "Hủy"
    });
  };

  const handleRemoveNpcStatus = (npcName, statusName) => {
      dispatchKnowledge({ type: 'UPDATE_NPC_STATUS', payload: { npcName, removeStatusName: statusName } });
  };

  const handleDeleteNpc = (npcNameToDelete) => {
    setConfirmationModal({
        show: true,
        title: `Xác Nhận Xóa NPC`,
        content: `Bạn có chắc chắn muốn xóa vĩnh viễn "${npcNameToDelete}" khỏi thế giới không? Mọi thông tin về mối quan hệ và trạng thái liên quan cũng sẽ bị xóa.`,
        onConfirm: () => {
            // (THAY ĐỔI V9.0.0)
            dispatchKnowledge({ type: 'DELETE_NPC', payload: npcNameToDelete });
            setModalMessage({ show: true, title: "Thành Công", content: `Đã xóa NPC "${npcNameToDelete}".`, type: "success" });
        },
        confirmText: "Xóa Vĩnh Viễn",
        cancelText: "Hủy"
    });
  };

  const handleUpdateXungHo = (npcName, xungHoData) => {
    // (THAY ĐỔI V9.0.0)
    dispatchKnowledge({ type: 'UPDATE_XUNGHO', payload: { npcName, player: xungHoData.player, npc: xungHoData.npc } });
    setModalMessage({ show: true, title: "Thành Công", content: `Đã cập nhật xưng hô cho ${npcName}.`, type: "success" });
  };
  
  const handleSaveNpcDetails = (updatedData) => {
      const { OldName, Name, Description, TrueEgo, Persona, StateOfMind, Boundaries, Goal, Beliefs, Plan, HeightCm, Age, Occupation } = updatedData;

      if (!Name || Name.trim() === '') {
          setModalMessage({ show: true, title: "Lỗi Lưu", content: "Tên NPC không được để trống.", type: "error" });
          return;
      }

      if (OldName && OldName !== Name) {
          // --- GIAO THỨC LỘT MẶT NẠ ---
          // Đổi tên và di dời toàn bộ dữ liệu tình cảm
          dispatchKnowledge({ type: 'UPDATE_NPC_IDENTITY', payload: { OldName, NewName: Name, Description, TrueEgo, Persona, StateOfMind, Boundaries, Goal, Beliefs, HeightCm, Age, Occupation } });
          dispatchKnowledge({ type: 'UPDATE_NPC_FIELD', payload: { name: Name, field: 'Plan', value: Plan } });
          
          // Bắn thông báo vào cốt truyện để ép AI ghi nhớ tên mới
          setStoryHistory(prev => [...prev, { 
              type: 'system', 
              content: `🎭 [Hệ thống]: Danh tính thực sự của [${OldName}] đã được cập nhật thành [${Name}]. Từ nay AI sẽ ghi nhận và sử dụng tên gọi mới này.`, 
              id: crypto.randomUUID() 
          }]);
          
          setModalMessage({ show: true, title: "Lộ Thân Phận", content: `Đã đổi tên ${OldName} thành ${Name}. AI đã được thông báo!`, type: "success" });
      } else {
          // --- CẬP NHẬT BÌNH THƯỜNG (Giữ nguyên code cũ) ---
          dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: 'Description', NewValue: Description } });
          dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: 'TrueEgo', NewValue: TrueEgo } });
          dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: 'Persona', NewValue: Persona } });
          dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: 'StateOfMind', NewValue: StateOfMind } });
          dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: 'Boundaries', NewValue: Boundaries } });
          dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: 'Goal', NewValue: Goal } });
          dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: 'Beliefs', NewValue: Beliefs } });
          dispatchKnowledge({ type: 'UPDATE_NPC_FIELD', payload: { name: Name, field: 'Plan', value: Plan } });
          if (HeightCm !== undefined) dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: 'HeightCm', NewValue: HeightCm } });
          if (Age !== undefined) dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: 'Age', NewValue: Age } });
          if (Occupation !== undefined) dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: 'Occupation', NewValue: Occupation } });

          setModalMessage({ show: true, title: "Thành Công", content: `Đã cập nhật chi tiết cho ${Name}.`, type: "success" });
      }
      setShowEditNpcModal(false);
  };

  // (v28) AI điền nhanh thông tin Age/HeightCm/Occupation cho NPC từ accordion
  const handleAiQuickFillNpc = async (npc) => {
      const result = await handleGenerateNpcLore(npc, storyHistory, memories);
      if (!result) return;
      const { Name } = npc;
      // Chỉ cập nhật các trường còn trống để không ghi đè dữ liệu hiện có
      const fieldsToUpdate = [
          { field: 'Age',        value: result.Age        || result.age        || npc.Age },
          { field: 'HeightCm',   value: result.HeightCm   || result.heightCm   || npc.HeightCm },
          { field: 'Occupation', value: result.Occupation || result.occupation || npc.Occupation },
          { field: 'Description', value: result.Description || npc.Description },
          { field: 'TrueEgo',    value: result.TrueEgo    || npc.TrueEgo },
          { field: 'Persona',    value: result.Persona    || npc.Persona },
          { field: 'StateOfMind',value: result.StateOfMind|| npc.StateOfMind },
          { field: 'Boundaries', value: result.Boundaries || npc.Boundaries },
          { field: 'Goal',       value: result.Goal       || npc.Goal },
          { field: 'Beliefs',    value: result.Beliefs    || npc.Beliefs },
      ];
      fieldsToUpdate.forEach(({ field, value }) => {
          if (value) dispatchKnowledge({ type: 'LORE_UPDATE', payload: { Type: 'NPC', Name, Field: field, NewValue: value } });
      });
      // Plan xử lý riêng qua UPDATE_NPC_FIELD
      const safePlan = Array.isArray(result.Plan) ? result.Plan.join('; ') : (result.Plan ? String(result.Plan) : '');
      if (safePlan && !safePlan.toLowerCase().includes('nobita')) {
          dispatchKnowledge({ type: 'UPDATE_NPC_FIELD', payload: { name: Name, field: 'Plan', value: safePlan } });
      }
      // (v33) Không hiện thông báo — auto-fill chạy nền, không làm phiền người chơi
  };

  // ================================================================
  // (MỚI) AI KÍ ỨC CỐT LÕI — Phân tích lịch sử truyện để tạo kí ức cốt lõi
  // Chỉ ghi lại những sự kiện ĐỊNH HÌNH cuộc đời: dịch bệnh, khủng bố, mất người thân,
  // lời thề quan trọng, ngày đặc biệt — KHÔNG ghi chuyện vặt vãnh hàng ngày.
  // ================================================================
  const handleAiGenerateCoreMemory = async (silent = false) => {
      if (isGeneratingCoreMemory) return;
      setIsGeneratingCoreMemory(true);
      try {
          const allStoryEntries = storyHistory.filter(i => i.type === 'story');
          if (allStoryEntries.length < 3) {
              if (!silent) setModalMessage({ show: true, title: 'Chưa đủ truyện', content: 'Hãy chơi thêm vài lượt để AI có đủ dữ liệu phân tích.', type: 'info' });
              return;
          }
          // Lấy toàn bộ story để AI có đủ bức tranh lịch sử
          const fullStory = allStoryEntries.map(i => i.content.replace(/\[[A-Z_]+:[^\]]*\]/g, '').trim()).join('\n\n---\n\n').slice(0, 8000);

          const prompt = `Ngươi là một nhà sử học chuyên ghi chép "Biên Niên Sử Cá Nhân" — những dấu mốc BI KỊCH và VINH QUANG định hình vĩnh viễn con người của nhân vật chính.

**ĐỊNH NGHĨA KÍ ỨC CỐT LÕI:** Là những sự kiện CÓ TẦM ẢNH HƯỞNG LỚN, để lại vết thương hoặc dấu ấn không xóa được trong tâm hồn/số phận nhân vật. Ví dụ:
- Đại dịch bệnh/thiên tai/chiến tranh mà nhân vật đã sống sót hoặc chứng kiến
- Vụ ám sát, khủng bố, tàn sát tập thể
- Cái chết của người thân/bạn tri kỷ
- Ngày nhân vật đạt đỉnh cao hoặc rơi xuống vực thẳm cuộc đời
- Lời thề thiêng liêng trước tổ tiên/thần linh/kẻ thù
- Khoảnh khắc phản bội hoặc được cứu rỗi hoàn toàn thay đổi niềm tin
- Ngày đặc biệt thay đổi định mệnh (ngày thức tỉnh, ngày mất tất cả, ngày được chọn)

**TUYỆT ĐỐI KHÔNG GHI:** Việc ngủ muộn, ăn gì hôm nay, nghe chuyện cười, đi mua sắm, gặp gỡ bình thường, tán gẫu với NPC bình thường, các hành động lặt vặt hàng ngày.

**Nhân vật chính:** ${gameSettings.characterName || 'Nhân vật'}
**Bối cảnh thế giới:** ${gameSettings.theme || ''} — ${gameSettings.setting || ''}

**TOÀN BỘ DIỄN BIẾN TRUYỆN:**
"""
${fullStory}
"""

**KÍ ỨC CỐT LÕI HIỆN TẠI (đã được lưu trước đó):**
${coreMemories && coreMemories.length > 0 ? coreMemories.map(m => `- ${m.content}`).join('\n') : 'Chưa có.'}

**NHIỆM VỤ:** Phân tích toàn bộ diễn biến. Chiết xuất TỐI ĐA 8 kí ức cốt lõi theo đúng định nghĩa trên. Nếu kí ức cũ vẫn còn đúng, GIỮ LẠI. Nếu có sự kiện mới đủ tầm, THÊM VÀO. Sắp xếp theo thứ tự thời gian.
Viết mỗi kí ức: "[Thời điểm/Bối cảnh] — [Sự kiện cốt lõi] — [Hậu quả/Ý nghĩa với nhân vật]"

Trả về JSON array thuần túy KHÔNG có markdown:
["Kí ức 1...", "Kí ức 2...", ...]`;

          const activeKey = '';
          const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${activeKey}`;
          const payload = {
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.1 },
              safetySettings: [
                  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
                  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
                  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
                  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
              ],
          };
          const response = await fetchWithRetry401(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, 30000);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          const resultText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const jsonMatch = resultText.replace(/```json/gi, '').replace(/```/g, '').trim().match(/\[[\s\S]*\]/);
          if (!jsonMatch) { console.warn('[AI Core Memory] Không parse được JSON'); return; }
          const memories = JSON.parse(jsonMatch[0]);
          if (!Array.isArray(memories) || memories.length === 0) return;
          setCoreMemories(memories.slice(0, 8).map(content => ({
              id: crypto.randomUUID(),
              content: typeof content === 'string' ? content.trim() : String(content).trim(),
              timestamp: Date.now(),
          })));
          console.log(`[AI Core Memory] ✅ Đã cập nhật ${Math.min(memories.length, 8)} kí ức cốt lõi.`);
      } catch (e) {
          console.error('[AI Core Memory] Lỗi:', e);
          if (!silent) setModalMessage({ show: true, title: 'Lỗi AI', content: 'AI không thể phân tích kí ức lúc này. Thử lại nhé!', type: 'error' });
      } finally {
          setIsGeneratingCoreMemory(false);
      }
  };

  // ================================================================
  // (MỚI) AI TÓM TẮT NVC — Tự động điền/cập nhật hồ sơ nhân vật chính
  // ================================================================
  const handleAiQuickFillPlayer = async (silent = false) => {
      if (isGeneratingPlayerFill) return;
      setIsGeneratingPlayerFill(true);
      try {
          const recentStory = storyHistory.filter(i => i.type === 'story').slice(-15).map(i => i.content.replace(/\[[A-Z_]+:[^\]]*\]/g, '').trim()).join('\n\n---\n\n');
          const prompt = `Ngươi là một Game Designer chuyên xây dựng hồ sơ nhân vật. Hãy phân tích diễn biến truyện và cập nhật hồ sơ nhân vật chính.

**Thông tin hiện tại:**
- Tên: ${gameSettings.characterName || 'Chưa rõ'}
- Bối cảnh: ${gameSettings.theme} — ${gameSettings.setting}
- Tính cách: ${gameSettings.customCharacterPersonality || gameSettings.characterPersonality || 'Chưa rõ'}
- Tiểu sử: ${gameSettings.characterBackstory || 'Chưa có'}
- Mục tiêu: ${gameSettings.characterGoal || 'Chưa có'}
- Tuổi: ${gameSettings.characterAge || 'Chưa rõ'}
- Chiều cao: ${gameSettings.characterHeightCm ? `${gameSettings.characterHeightCm} cm` : 'Chưa rõ'}
- Nghề nghiệp: ${gameSettings.characterOccupation || 'Chưa rõ'}

**Diễn biến truyện gần nhất (15 lượt):**
"""
${recentStory.slice(0, 4000) || 'Chưa có.'}
"""

**YÊU CẦU:** Dựa vào bối cảnh thế giới và diễn biến, hãy suy luận và điền/cập nhật hồ sơ. Ưu tiên giữ nguyên thông tin đã có nếu phù hợp.
Trả về JSON thuần túy KHÔNG có markdown:
{
  "characterAge": "...",
  "characterHeightCm": "...(CHỈ SỐ, không kèm đơn vị)...",
  "characterOccupation": "...",
  "characterBackstory": "...(2-3 câu ngắn gọn, súc tích)...",
  "characterGoal": "...(mục tiêu rõ ràng nhất hiện tại)..."
}`;

          const activeKey = '';
          const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${activeKey}`;
          const payload = {
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.2 },
              safetySettings: [
                  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
                  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
                  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
                  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
              ],
          };
          const response = await fetchWithRetry401(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, 25000);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          const resultText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const jsonMatch = resultText.replace(/```json/gi, '').replace(/```/g, '').trim().match(/\{[\s\S]*\}/);
          if (!jsonMatch) { console.warn('[AI Player Fill] Không parse được JSON'); return; }
          const parsed = JSON.parse(jsonMatch[0]);
          setGameSettings(prev => ({
              ...prev,
              characterAge: parsed.characterAge || prev.characterAge,
              characterHeightCm: parsed.characterHeightCm || prev.characterHeightCm,
              characterOccupation: parsed.characterOccupation || prev.characterOccupation,
              characterBackstory: parsed.characterBackstory || prev.characterBackstory,
              characterGoal: parsed.characterGoal || prev.characterGoal,
              useCharacterGoal: parsed.characterGoal ? true : prev.useCharacterGoal,
          }));
          console.log('[AI Player Fill] ✅ Đã cập nhật hồ sơ NVC.');
      } catch (e) {
          console.error('[AI Player Fill] Lỗi:', e);
      } finally {
          setIsGeneratingPlayerFill(false);
      }
  };

  // (MỚI V18.6) Hàm xử lý lưu thông tin Main
  const handleSavePlayerDetails = (updatedData) => {
      const { Name, Backstory, Personality, Goal, HeightCm, Age, Occupation } = updatedData;
      if (!Name || Name.trim() === '') {
          setModalMessage({ show: true, title: "Lỗi", content: "Tên nhân vật không được để trống.", type: "error" });
          return;
      }
      const isNameChanged = gameSettings.characterName !== Name;

      setGameSettings(prev => ({
          ...prev,
          characterName: Name,
          characterBackstory: Backstory,
          characterPersonality: 'Tùy chỉnh...',
          customCharacterPersonality: Personality,
          characterGoal: Goal || '',
          useCharacterGoal: (Goal || '').trim() !== '',
          characterHeightCm: HeightCm || '',
          characterAge: Age || '',
          characterOccupation: Occupation || ''
      }));

      if (isNameChanged) {
          setStoryHistory(prev => [...prev, {
              type: 'system',
              content: `🎭 [Hệ thống]: Nhân vật chính đã đổi thân phận/tên thành [${Name}]. Từ nay AI và hệ thống sẽ nhận diện bằng tên gọi mới này.`,
              id: crypto.randomUUID()
          }]);
      }
      setModalMessage({ show: true, title: "Thành Công", content: "Đã cập nhật thành công thông tin Nhân Vật Chính.", type: "success" });
      setShowEditPlayerModal(false);
  };

  const restartGame = () => {
    setConfirmationModal({
        show: true, title: 'Bắt Đầu Lại?', content: 'Lưu tiến trình hiện tại trước khi bắt đầu lại?',
        onConfirm: async () => { 
            if (currentGameId) await saveGameProgress();
            handleStartNewGame();
        },
        onCancel: () => handleStartNewGame(),
        confirmText: 'Lưu và Bắt đầu lại', cancelText: 'Bắt đầu lại (Không lưu)'
    });
  };

  const goHome = () => {
    if (currentScreen === 'gameplay' && storyHistory.length > 0) { 
         setConfirmationModal({
            show: true, title: 'Về Trang Chủ?', content: 'Lưu tiến trình game trước khi về trang chủ?',
            onConfirm: async () => {
                if (currentGameId) await saveGameProgress();
                setCurrentScreen('initial');
            },
            onCancel: () => setCurrentScreen('initial'),
        confirmText: 'Lưu và Về Home', cancelText: 'Về Home (Không lưu)'
    });
} else setCurrentScreen('initial');
};

const formatStoryText = useCallback((textRaw) => {
      if (!textRaw) return null;

      // (FIX CRASH UI) Khôi phục lại biến lightMode từ appearance
      const lightMode = appearance.theme === 'light' || appearance.theme === 'sepia';

      let safeRaw = textRaw;

    // --- (FIX V15.7) LÀM SẠCH NGOẶC KÉP CẢN ĐƯỜNG ---
    // Đề phòng AI lanh chanh đổi ngoặc thẳng thành ngoặc cong thông minh làm gãy Regex
    safeRaw = safeRaw.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");

    // --- (MỚI) TRÍCH XUẤT VÀ THAY THẾ TẤT CẢ SCENE HEADER THÀNH BLOCK ---
    const sceneHeaders = [];
    const extractHeaderRegex = /(?:\*+)?\[\s*SCENE_HEADER\s*:\s*(.*?)\s*\](?:\*+)?/gi;

    safeRaw = safeRaw.replace(extractHeaderRegex, (match, content) => {
        const headerData = parseKeyValueString(content);
        sceneHeaders.push(headerData);
        return `\n\n__SCENE_HEADER_BLOCK_${sceneHeaders.length - 1}__\n\n`;
    });
    // -------------------------------------------------------------------------------

    // --- (FIX V12.2.4) LƯỚI LỌC MỎ NEO - SỨC CHỊU ĐỰNG TỐI ĐA ---
    if (!/\[\s*INTERLUDE/i.test(safeRaw)) {
        // (FIX LỖI BĂNG HÌNH NUỐT TIMESTAMP V13.9) Đồng bộ lưới ngắt thời gian
        const safeFallbackRegex = /(?:\n\s*)(["'*]*)(Trong khi đó|Cùng lúc đó|Ở một nơi khác|Tại một nơi khác|Mặt khác|(?:Tại|Ở)[^\n]+?\.\.\.)(["'*]*)(?:,\s*|\s+|-|\n)([\s\S]*?)(?=\n\s*(?:["'*]*)(?:\d{1,2}:\d{2}|\d{1,2}h|Thứ\s+|Sáng|Trưa|Chiều|Tối|Ngày|Đêm|Hôm|Đến|Trở lại|Về phần|Bên phía|Lúc này|Bấy giờ|Tuy nhiên|Sau đó|Sau khi|Thoắt cái|Nháy mắt|Chớp mắt|Thoáng chốc|Không lâu sau|(?:Vài|Một|Mấy|Nửa)\s+(?:lát|lúc|chốc|giây|phút|giờ|tiếng|canh|ngày|đêm|tuần|tháng|năm|thập kỷ|thế kỷ)|Mùa\s+(?:xuân|hạ|thu|đông)|\*\*\*)|(?:\n\s*\d+\.)|\n\s*--- LỰA CHỌN ---|\n\s*\n|$)/gi;
        
        safeRaw = safeRaw.replace(safeFallbackRegex, (match, openQuote, trigger, closeQuote, content) => {
            let autoType = "Daily";
            const lowerContent = (trigger + " " + content).toLowerCase();
            
            if (/(đỏ mặt|rung động|khoái cảm|rên rỉ|nóng ran|nhạy cảm|mơn trớn|tương tư|nhớ nhung|kẹp chặt|hơi thở dồn dập)/i.test(lowerContent)) {
                autoType = "Romance";
            } else if (/(mạng xã hội|facebook|zalo|tin đồn|bàn tán|xôn xao|group|diễn đàn|bài viết|confession|bức ảnh|tin nhắn)/i.test(lowerContent)) {
                autoType = "Rumor";
            } else if (/(vụ án|sát nhân|chất kích thích|tội phạm|giết|máu|âm mưu|nguy hiểm|sát khí|cảnh sát)/i.test(lowerContent)) {
                autoType = "Danger";
            } else if (/(bí ẩn|manh mối|không rõ)/i.test(lowerContent)) {
                autoType = "Mystery";
            }

            return `\n\n[INTERLUDE: Type="${autoType}"]\n${openQuote}${trigger}${closeQuote}\n${content.trim()}\n[/INTERLUDE]\n\n`;
        });
    }

    // --- TÁCH BLOCK VÀ ĐỌC THAM SỐ TYPE (BAO DUNG VỚI MỌI LỖI AI) ---
    const interludes = [];
    // (FIX V15.8) REGEX TUYỆT ĐỐI: Chống lồng ghép Băng hình và bao dung lỗi quên dấu hai chấm (VD: [INTERLUDE Type=Daily])
    const extractInterludeRegex = /(?:\*+)?\[\s*INTERLUDE\s*(?:[:\s]*Type\s*=\s*["']?([^"'\]]+)["']?\s*)?\](?:\*+)?([\s\S]*?)(?:(?:\*+)?\[\s*\/\s*INTERLUDE\s*\](?:\*+)?|(?:\*+)?<\/\s*INTERLUDE\s*>(?:\*+)?|\n\s*\/?INTERLUDE\s*\]?|(?=\n\s*--- LỰA CHỌN)|(?=\n\s*\d+\.\s)|(?=(?:\*+)?\[\s*INTERLUDE)|$)/gi;

    let textWithPlaceholders = safeRaw.replace(extractInterludeRegex, (match, type, content) => {
        interludes.push({
            type: (type || 'Daily').trim(), 
            content: content.trim()
        });
        return `\n\n__INTERLUDE_BLOCK_${interludes.length - 1}__\n\n`; 
    });

    const text = processNarration(textWithPlaceholders);

    const processLine = (lineContent) => {
        let segments = [{ type: 'text', content: lineContent }];
        const allLoreEntries = [];
        if (knowledgeBase) {
            const allLoreCategories = ['npcs', 'items', 'locations', 'inventory', 'playerSkills', 'playerStatus', 'titles'];
            allLoreCategories.forEach(category => {
                (knowledgeBase[category] || []).forEach(loreItem => {
                    const itemName = loreItem.Name || loreItem.name || loreItem.title; 
                    if (itemName && itemName.trim() !== "") allLoreEntries.push({ name: itemName.trim(), category, originalItem: loreItem });
                });
            });
        }
        allLoreEntries.sort((a, b) => b.name.length - a.name.length);

        allLoreEntries.forEach(entry => {
            const { name: loreName, category, originalItem } = entry;
            const newSegments = [];
            segments.forEach(segment => {
                if (segment.type === 'text') {
                    const regex = new RegExp(`(\\b${loreName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b)`, 'gi');
                    const parts = segment.content.split(regex);
                    for (let i = 0; i < parts.length; i++) {
                        if (parts[i].toLowerCase() === loreName.toLowerCase()) newSegments.push({ type: 'lore', text: parts[i], category, originalItem });
                        else if (parts[i] !== "") newSegments.push({ type: 'text', content: parts[i] });
                    }
                } else newSegments.push(segment);
            });
            segments = newSegments;
        });
        
        return segments.map((segment, index) => {
            if (segment.type === 'text') {
                let formattedSegment = segment.content;
                formattedSegment = formattedSegment.replace(/(?<!\w)\*([^*]+)\*(?!\w)/g, '<em class="text-amber-300 italic">"$1"</em>'); 
                return <span key={`segment-${index}`} dangerouslySetInnerHTML={{ __html: formattedSegment }} />;
            } else if (segment.type === 'lore') {
                return <span key={`lore-${segment.originalItem.id}-${index}`} className="text-cyan-400 hover:text-cyan-300 underline cursor-pointer font-semibold transition-colors" onClick={(e) => { e.stopPropagation(); openQuickLoreModal(segment.originalItem, segment.category); }}>{segment.text}</span>;
            }
            return null; 
        });
    };

    // Hàm Helper Render UI cho Scene Header
    const renderSceneHeader = (headerData, index, isInterlude = false) => {
        return (
            <div key={`header-${index}`} className={`flex flex-col items-center ${index === 0 && !isInterlude ? 'mb-6 mt-2' : 'my-8'} w-full`}>
                <span className={`bg-[#0B0F19] px-4 text-[10px] font-bold tracking-[0.3em] uppercase mb-4 z-10 ${index === 0 && !isInterlude ? 'text-gray-500' : 'text-indigo-400'}`}>
                    {index === 0 && !isInterlude ? 'Diễn biến câu chuyện' : 'Chuyển Cảnh'}
                </span>
                
                <div className={`flex flex-wrap justify-center gap-2 md:gap-3 py-3 px-4 rounded-xl border shadow-lg ${lightMode ? 'bg-white/80 border-gray-300' : 'bg-black/40 border-[#2E3C56]/80 backdrop-blur-md'}`}>
                    {headerData.Time && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-900/20 border border-amber-500/30 text-amber-300/90 text-[11px] font-bold shadow-[0_0_10px_rgba(245,158,11,0.1)]">
                            <span className="text-sm">⏳</span> {headerData.Time}
                        </div>
                    )}
                    {headerData.Date && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-900/20 border border-orange-500/30 text-orange-300/90 text-[11px] font-bold shadow-[0_0_10px_rgba(249,115,22,0.1)]">
                            <span className="text-sm">📅</span> {headerData.Date}
                        </div>
                    )}
                    {headerData.Location && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-900/20 border border-rose-500/30 text-rose-300/90 text-[11px] font-bold shadow-[0_0_10px_rgba(244,63,94,0.1)]">
                            <span className="text-sm">📍</span> {headerData.Location}
                        </div>
                    )}
                    {headerData.Weather && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-900/20 border border-sky-500/30 text-sky-300/90 text-[11px] font-bold shadow-[0_0_10px_rgba(14,165,233,0.1)]">
                            <span className="text-sm">🌤️</span> {headerData.Weather}
                        </div>
                    )}
                    {headerData.Atmosphere && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-900/20 border border-emerald-500/30 text-emerald-300/90 text-[11px] font-bold shadow-[0_0_10px_rgba(16,185,129,0.1)]">
                            <span className="text-sm">🍃</span> {headerData.Atmosphere}
                        </div>
                    )}
                </div>
            </div>
        );
    };

    const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim() !== '').map((paragraph, pIndex) => {
        
        // 0. KIỂM TRA SCENE HEADER BÊN NGOÀI BĂNG HÌNH
        const headerMatch = paragraph.match(/__SCENE_HEADER_BLOCK_(\d+)__/);
        if (headerMatch) {
            const headerIndex = parseInt(headerMatch[1], 10);
            return renderSceneHeader(sceneHeaders[headerIndex], headerIndex, false);
        }

        // 1. KIỂM TRA KHUNG BĂNG HÌNH CÓ CHỨA SCENE HEADER KHÔNG
        const interludeMatch = paragraph.match(/__INTERLUDE_BLOCK_(\d+)__/);
        if (interludeMatch) {
            const interludeIndex = parseInt(interludeMatch[1], 10);
            const interludeData = interludes[interludeIndex];
            // (SỬA LỖI v24) Tách phần văn bản PHÍA SAU placeholder ra khỏi khung interlude
            // Nếu AI không xuống dòng đúng, nội dung sau interlude sẽ nằm chung paragraph → fix bằng cách render riêng
            const afterPlaceholder = paragraph.replace(/__INTERLUDE_BLOCK_\d+__/, '').trim();
            
            // Render từng dòng bên trong khung Interlude, soi xét xem có Scene Header nào trà trộn không
            const processedInterludeLines = interludeData.content.split('\n').filter(l => l.trim() !== '').map((line, lIdx) => {
                const innerHeaderMatch = line.match(/__SCENE_HEADER_BLOCK_(\d+)__/);
                if (innerHeaderMatch) {
                    const hIdx = parseInt(innerHeaderMatch[1], 10);
                    return renderSceneHeader(sceneHeaders[hIdx], hIdx, true);
                }

                return (
                    <React.Fragment key={`int-line-${lIdx}`}>
                        {processLine(line)}
                        {lIdx < interludeData.content.split('\n').length - 1 && <br />}
                    </React.Fragment>
                );
            });

            // --- GIAI ĐOẠN 3: LÊN UI RIÊNG CHO BĂNG HÌNH MXH ---
            const isRumor = interludeData.type?.toLowerCase() === 'rumor';
            
            let rumorIcon = '📱';
            let rumorText = 'CỘNG ĐỒNG MẠNG';
            const style = gameSettings.narratorStyle;

            if (style === 'Kiếm Hiệp / Cổ Đại' || style === 'Đông Phương Huyền Huyễn') {
                rumorIcon = '📜';
                rumorText = 'TIN ĐỒN GIANG HỒ';
            } else if (style === 'Tây Phương Kỳ Huyễn (Fantasy)') {
                rumorIcon = '🍻';
                rumorText = 'TIN TỨC QUÁN TRỌ';
            } else if (style === 'Lịch Sử Quân Sự') {
                rumorIcon = '⛺';
                rumorText = 'TÌNH BÁO QUÂN DOANH';
            } else if (style !== 'Đô Thị Hiện Đại') {
                rumorIcon = '🗣️';
                rumorText = 'LỜI ĐỒN ĐẠI';
            }

            if (isRumor) {
                return (
                    <React.Fragment key={`p-${pIndex}`}>
                        <div className="my-10">
                            {/* Khung CỘNG ĐỒNG MẠNG — tách biệt hoàn toàn, overflow:visible để badge nổi lên */}
                            <div className="relative bg-[#0e1525] rounded-2xl border border-blue-500/40 shadow-[0_5px_25px_rgba(59,130,246,0.12)] overflow-visible">
                                {/* Badge tiêu đề nổi lên trên viền khung */}
                                <div className="absolute -top-[14px] left-1/2 -translate-x-1/2 z-10 bg-[#0b1323] border border-blue-500/60 text-blue-200 text-[10px] font-bold px-4 py-1 rounded-full uppercase tracking-widest flex items-center gap-1.5 shadow-lg backdrop-blur-md whitespace-nowrap">
                                    <span className="text-[14px] -mt-0.5">{rumorIcon}</span> {rumorText}
                                </div>
                                {/* Nội dung — padding-top đủ để không bị che bởi badge */}
                                <div className="px-5 pt-7 pb-5 italic text-gray-300 leading-relaxed" style={{ fontSize: `${appearance.fontSize}px` }}>
                                    {processedInterludeLines}
                                </div>
                            </div>
                        </div>
                        {/* (SỬA LỖI v24) Nội dung dư thừa nằm cùng paragraph với placeholder → render riêng bên ngoài khung */}
                        {afterPlaceholder && (
                            <p className="mb-4 leading-relaxed mt-4">
                                {processLine(afterPlaceholder)}
                            </p>
                        )}
                    </React.Fragment>
                );
            }

            // Render Interlude thông thường (không phải rumor)
            const translateInterludeType = (type) => {
                const map = {
                    daily: 'Đời Thường',
                    romance: 'Tình Cảm',
                    rumor: 'Tin Đồn',
                    danger: 'Hiểm Nguy',
                    mystery: 'Bí Ẩn',
                    reaction: 'Phản Ứng',
                    paused: 'Tạm Dừng'
                };
                return map[type?.toLowerCase()] || (type ? type.charAt(0).toUpperCase() + type.slice(1) : 'Chuyển Cảnh');
            };
            const interludeTypeLabel = translateInterludeType(interludeData.type);
            return (
                <React.Fragment key={`p-${pIndex}`}>
                    <div className="my-8">
                        <div className="italic text-gray-300 leading-relaxed px-4 md:px-8 border-l-2 border-gray-600/30" style={{ fontSize: `${appearance.fontSize}px` }}>
                            {processedInterludeLines}
                        </div>
                    </div>
                    {/* (SỬA LỖI v24) Nội dung dư thừa nằm cùng paragraph với placeholder → render riêng bên ngoài khung */}
                    {afterPlaceholder && (
                        <p className="mb-4 leading-relaxed">
                            {processLine(afterPlaceholder)}
                        </p>
                    )}
                </React.Fragment>
            );
        }

        // 3. Render đoạn văn bản cốt truyện bình thường
        return (
            <p key={`p-${pIndex}`} className="mb-4 leading-relaxed">
                {paragraph.split('\n').filter(line => line.trim() !== '').map((line, lineIndex) => (
                    <React.Fragment key={`line-${lineIndex}`}>
                        {processLine(line)}
                        {lineIndex < paragraph.split('\n').length - 1 && <br />} 
                    </React.Fragment>
                ))}
            </p>
        );
    });

    return <>{paragraphs}</>;
  }, [knowledgeBase, openQuickLoreModal, appearance.fontSize, gameSettings.narratorStyle, appearance.theme]); 

if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-4">
        <div className="text-2xl animate-pulse">Đang tải và xác thực...</div>
      </div>
    );
  }
  
  return (
    <div className="font-['Arial',_sans-serif] text-white">
      {currentScreen === 'initial' && <InitialScreen onStartNewGame={handleStartNewGame} setShowLoadGameModal={setShowLoadGameModal} savedGames={savedGames} userId={userId} handleLoadGameFromFile={handleLoadGameFromFile} />}
      {currentScreen === 'setup' && <GameSetupScreen goHome={goHome} gameSettings={gameSettings} handleInputChange={handleInputChange} initializeGame={initializeGame} isLoading={isLoading} handleFetchSuggestions={handleFetchSuggestions} isFetchingSuggestions={isFetchingSuggestions} handleGenerateBackstory={handleGenerateBackstory} isGeneratingContent={isGeneratingContent} handleGenerateDifficultyDescription={handleGenerateDifficultyDescription} isGeneratingDifficultyDesc={isGeneratingDifficultyDesc} addInitialWorldElement={addInitialWorldElement} removeInitialWorldElement={removeInitialWorldElement} handleInitialElementChange={handleInitialElementChange} handleGenerateInitialElementDescription={handleGenerateInitialElementDescription} isGeneratingInitialElementDesc={isGeneratingInitialElementDesc} handleGenerateGoal={handleGenerateGoal} isGeneratingGoal={isGeneratingGoal} handleGenerateCharacterName={handleGenerateCharacterName} isGeneratingCharacterName={isGeneratingCharacterName} handleGenerateInitialSkill={handleGenerateInitialSkill} isGeneratingInitialSkill={isGeneratingInitialSkill} handleSaveSetupToFile={handleSaveSetupToFile} handleLoadSetupFromFile={handleLoadSetupFromFile} addCoreRule={addCoreRule} updateCoreRule={updateCoreRule} deleteCoreRule={deleteCoreRule} handleAutoGenerateSetup={handleAutoGenerateSetup} isAutoGeneratingSetup={isAutoGeneratingSetup} />}
      {currentScreen === 'gameplay' && <GameplayScreen goHome={goHome} gameSettings={gameSettings} restartGame={restartGame} storyHistory={storyHistory} isLoading={isLoading} currentStory={currentStory} streamingText={streamingText} choices={choices} handleChoice={handleChoice} formatStoryText={formatStoryText} customActionInput={customActionInput} setCustomActionInput={setCustomActionInput} handleCustomAction={handleCustomAction} knowledgeBase={knowledgeBase} setShowCharacterInfoModal={setShowCharacterInfoModal} handleGenerateSuggestedActions={handleGenerateSuggestedActions} isGeneratingSuggestedActions={isGeneratingSuggestedActions} isSaving={isSaving} setShowMemoryModal={setShowMemoryModal} setShowWorldKnowledgeModal={setShowWorldKnowledgeModal} finalPersonality={finalPersonality} handleSaveGameToFile={handleSaveGameToFile} handleRemoveStatus={handleRemoveStatus} appearance={appearance} setShowAppearanceModal={setShowAppearanceModal} setShowAuditModal={setShowAuditModal} openQuickLoreModal={openQuickLoreModal} handleRewriteLastTurn={handleRewriteLastTurn} handleEditStoryLine={handleEditStoryLine} handleExportStoryToTxt={handleExportStoryToTxt} apiPhase={apiPhase} fetchGenericGeminiText={fetchGenericGeminiText} aiSummaries={timelineAiSummaries} setAiSummaries={setTimelineAiSummaries} />}
            <AuditRadarModal show={showAuditModal} onClose={() => setShowAuditModal(false)} onScan={handleAuditMissingTags} isAuditing={isAuditing} />

      {showLoadGameModal && <LoadGameModal savedGames={savedGames} loadGame={loadGame} setShowLoadGameModal={setShowLoadGameModal} setConfirmationModal={setConfirmationModal} userId={userId} setModalMessage={setModalMessage} />}
      {showCharacterInfoModal && <CharacterInfoModal 
          coreMemories={coreMemories} knowledge={knowledgeBase} coreRules={gameSettings.coreRules || []} show={showCharacterInfoModal} onClose={() => setShowCharacterInfoModal(false)} characterName={gameSettings.characterName} finalPersonality={finalPersonality} handleRemoveStatus={handleRemoveStatus} handleRemoveNpcStatus={handleRemoveNpcStatus} handleRemoveNpcSkill={handleRemoveNpcSkill} handleRemoveSpecificEmotion={handleRemoveSpecificEmotion} handleDeleteNpc={handleDeleteNpc} setEditingNpc={setEditingNpc} setShowEditXungHoModal={setShowEditXungHoModal} setShowEditNpcModal={setShowEditNpcModal} onEditGenericLore={handleEditGenericLoreClick} onDeleteGenericLore={handleDeleteGenericLoreClick} openQuickLoreModal={openQuickLoreModal} 
          handleToggleNpcScene={(npcName, currentStatus) => dispatchKnowledge({ type: currentStatus ? 'NPC_LEAVES_SCENE' : 'NPC_ENTERS_SCENE', payload: { Name: npcName } })} 
          gameSettings={gameSettings} setShowEditPlayerModal={setShowEditPlayerModal}
          onAiQuickFill={handleAiQuickFillNpc} isGeneratingQuickFill={isGeneratingLore}
          onAiGenerateCoreMemory={handleAiGenerateCoreMemory} isGeneratingCoreMemory={isGeneratingCoreMemory}
          onAiQuickFillPlayer={handleAiQuickFillPlayer} isGeneratingPlayerFill={isGeneratingPlayerFill}
      />}
      
      <EditPlayerModal show={showEditPlayerModal} onClose={() => setShowEditPlayerModal(false)} gameSettings={gameSettings} onSave={handleSavePlayerDetails} />

      <EditXungHoModal show={showEditXungHoModal} onClose={() => setShowEditXungHoModal(false)} npc={editingNpc} onSave={handleUpdateXungHo} />
      <EditNpcModal 
        show={showEditNpcModal} 
        onClose={() => setShowEditNpcModal(false)} 
        npc={editingNpc} 
        onSave={handleSaveNpcDetails} 
        isGeneratingLore={isGeneratingLore}
        onAiGenerate={async (data) => {
            const newLore = await handleGenerateNpcLore(data, storyHistory, memories);
            if (newLore && setEditingNpc) {
                // Ghi đè lên giao diện
                setEditingNpc(prev => ({ ...prev, ...newLore }));
                // (FIX CHÍ MẠNG 2): BẮT BUỘC PHẢI RETURN để hàm handleAiFill bên trong Modal chụp được dữ liệu và chạy lớp bảo vệ Kế hoạch!
                return newLore; 
            }
            return null;
        }}
      />
      {/* --- (MỚI GIAI ĐOẠN 2) RENDER EDIT LORE MODAL --- */}
      <EditGenericLoreModal
        show={showEditGenericLoreModal}
        onClose={() => setShowEditGenericLoreModal(false)}
        item={editingGenericLore}
        category={editGenericLoreCategory}
        onSave={handleSaveGenericLore}
        isGenerating={isGeneratingGenericLore}
        onAiGenerate={async (data) => {
            const newLore = await handleGenerateGenericLore(data, editGenericLoreCategory, storyHistory, memories);
            if (newLore && setEditingGenericLore) {
                setEditingGenericLore(prev => ({ ...prev, ...newLore }));
            }
        }}
      />
      {showQuickLoreModal && <QuickLoreModal loreItem={quickLoreContent} show={showQuickLoreModal} onClose={() => setShowQuickLoreModal(false)} />}
      
      {/* [BƯỚC 1.2 - MẢNH 3] TRUYỀN PROPS THẾ GIỚI VÀO MEMORY MODAL VÀ HÀM XÓA */}
      {showMemoryModal && <MemoryModal 
        show={showMemoryModal} 
        onClose={() => setShowMemoryModal(false)} 
        memories={memories} 
        worldEvents={knowledgeBase.worldEvents} 
        togglePinMemory={togglePinMemory} 
        clearAllMemories={clearAllMemories} 
        handleDeleteMemory={handleDeleteMemory} 
        handleDeleteWorldEvent={handleDeleteWorldEvent}
        handleSummarizeWorldEvents={handleSummarizeWorldEvents}
        isSummarizingWorld={isSummarizingWorld}
        handleUpgradeMemory={handleUpgradeMemory} 
        handleAddManualMemory={handleAddManualMemory} 
        handleEditMemory={handleEditMemory} 
        handleSummarizeUnpinnedMemories={handleSummarizeUnpinnedMemories} 
        isSummarizingMemories={isSummarizingMemories} 
      />}
      
      {/* --- (MỚI GIAI ĐOẠN 1.3) CẬP NHẬT TRUYỀN PROPS CHO TỪ ĐIỂN --- */}
      {showWorldKnowledgeModal && <WorldKnowledgeModal 
        show={showWorldKnowledgeModal} onClose={() => setShowWorldKnowledgeModal(false)} 
        worldKnowledge={knowledgeBase.worldKnowledge} encyclopedia={knowledgeBase.encyclopedia} 
        addRule={addWorldKnowledge} updateRule={updateWorldKnowledge} toggleRule={toggleWorldKnowledge} deleteRule={deleteWorldKnowledge} handleSaveKnowledgeToFile={handleSaveKnowledgeToFile} handleLoadKnowledgeFromFile={handleLoadKnowledgeFromFile} 
        addEncyclopediaEntry={addEncyclopediaEntry} updateEncyclopediaEntry={updateEncyclopediaEntry} deleteEncyclopediaEntry={deleteEncyclopediaEntry} handleSaveEncyclopediaToFile={handleSaveEncyclopediaToFile} handleLoadEncyclopediaFromFile={handleLoadEncyclopediaFromFile} 
        isFanfiction={gameSettings.isFanfiction} fanfictionIP={gameSettings.fanfictionIP} onUpdateFanfictionIP={(newIP) => setGameSettings(prev => ({...prev, fanfictionIP: newIP}))} onToggleFanfiction={() => setGameSettings(prev => ({...prev, isFanfiction: !prev.isFanfiction}))} 
      />}   
      {/* ----------------------------------------------------------- */}

      <SuggestionsModal show={showSuggestionsModal.show} title={showSuggestionsModal.title || "✨ Gợi Ý"} suggestions={showSuggestionsModal.suggestions} isLoading={showSuggestionsModal.isLoading} onSelect={(suggestion) => { if (showSuggestionsModal.fieldType) setGameSettings(prev => ({ ...prev, [showSuggestionsModal.fieldType]: suggestion })); }} onClose={() => setShowSuggestionsModal({ show: false, fieldType: null, suggestions: [], isLoading: false, title: '' })} />
      <SuggestedActionsModal show={showSuggestedActionsModal} suggestions={suggestedActionsList} isLoading={isGeneratingSuggestedActions} onSelect={(action) => { setCustomActionInput(action); setShowSuggestedActionsModal(false); }} onClose={() => setShowSuggestedActionsModal(false)} />
      <MessageModal show={modalMessage.show} title={modalMessage.title} content={modalMessage.content} type={modalMessage.type} onClose={() => setModalMessage({ show: false, title: '', content: '', type: 'info' })} />
      <ConfirmationModal show={confirmationModal.show} title={confirmationModal.title} content={confirmationModal.content} onConfirm={confirmationModal.onConfirm} onCancel={confirmationModal.onCancel} confirmText={confirmationModal.confirmText} cancelText={confirmationModal.cancelText} setConfirmationModal={setConfirmationModal} />
      
      <AppearanceModal show={showAppearanceModal} onClose={() => setShowAppearanceModal(false)} appearance={appearance} setAppearance={setAppearance} />
    </div>
  );
};


export default App;