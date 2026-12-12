(function (App) {
  'use strict';

  var TIERS = {
    lite: {
      id: 'lite',
      name: 'Lite',
      badge: 'Gói Khởi đầu',
      monthlyPrice: '299.000 VNĐ/tháng',
      yearlyPrice: '2.990.000 VNĐ/năm',
      monthlyNum: 299000,
      ccuLabel: '50–80 CCU',
      ccuMax: 80,
      unlockedZones: ['lobby', 'main-stage', 'content'],
      breakroomLimit: 0,
      boothLimit: 0,
      subtitleLangs: ['vi'],
      whiteLabel: false,
      hybridRtmp: false,
      crmSync: false,
      slaLabel: 'Ticket hỗ trợ giờ hành chính (≤ 4h)',
      summary: 'Phù hợp Workshop, lớp đào tạo nội bộ & sự kiện quy mô nhỏ.',
      features: {
        cloudDeck4k: true,
        soundboard: false,
        director4Layout: false,
        polls: true,
        vietqr: true,
        virtualBooth: false,
        leadScoring: false,
        aiRecap60s: false,
        viralCard: false,
        speedNetworking: false,
        whiteLabel: false,
        hybridRtmp: false,
        crmSync: false
      }
    },
    plus: {
      id: 'plus',
      name: 'Plus',
      badge: 'Tương tác',
      monthlyPrice: '999.000 VNĐ/tháng',
      yearlyPrice: '9.990.000 VNĐ/năm',
      monthlyNum: 999000,
      ccuLabel: '150 CCU',
      ccuMax: 150,
      unlockedZones: ['lobby', 'main-stage', 'networking', 'content'],
      breakroomLimit: 5,
      boothLimit: 0,
      subtitleLangs: ['vi', 'en'],
      whiteLabel: false,
      hybridRtmp: false,
      crmSync: false,
      slaLabel: 'Hỗ trợ trong phiên (< 10 phút)',
      summary: 'Mở khóa Phòng thảo luận nhóm, Speed-Networking & Studio cơ bản.',
      features: {
        cloudDeck4k: true,
        soundboard: true,
        director4Layout: true,
        polls: true,
        vietqr: true,
        virtualBooth: false,
        leadScoring: false,
        aiRecap60s: false,
        viralCard: false,
        speedNetworking: true,
        whiteLabel: false,
        hybridRtmp: false,
        crmSync: false
      }
    },
    pro: {
      id: 'pro',
      name: 'Pro',
      badge: 'Phổ biến B2B',
      monthlyPrice: '1.999.000 VNĐ/tháng',
      yearlyPrice: '19.990.000 VNĐ/năm',
      monthlyNum: 1999000,
      ccuLabel: '500 CCU',
      ccuMax: 500,
      unlockedZones: ['lobby', 'main-stage', 'networking', 'partner', 'exhibition', 'community', 'content'],
      breakroomLimit: 20,
      boothLimit: 5,
      subtitleLangs: ['vi', 'en', 'zh', 'ja', 'ko'],
      whiteLabel: false,
      hybridRtmp: false,
      crmSync: false,
      slaLabel: 'Tech Ops ưu tiên (< 5 phút)',
      summary: 'Đầy đủ 6 phân khu, Gian hàng Đối tác Lead Scoring & AI Recap 60s.',
      features: {
        cloudDeck4k: true,
        soundboard: true,
        director4Layout: true,
        polls: true,
        vietqr: true,
        virtualBooth: true,
        leadScoring: true,
        aiRecap60s: true,
        viralCard: true,
        speedNetworking: true,
        whiteLabel: false,
        hybridRtmp: false,
        crmSync: false
      }
    },
    maximum: {
      id: 'maximum',
      name: 'Maximum',
      badge: 'Enterprise',
      monthlyPrice: '3.999.000 VNĐ/tháng',
      yearlyPrice: '39.990.000 VNĐ/năm',
      monthlyNum: 3999000,
      ccuLabel: '1.500+ CCU',
      ccuMax: 1500,
      unlockedZones: ['lobby', 'main-stage', 'networking', 'partner', 'exhibition', 'community', 'content'],
      breakroomLimit: 999,
      boothLimit: 25,
      subtitleLangs: ['vi', 'en', 'zh', 'ja', 'ko'],
      whiteLabel: true,
      hybridRtmp: true,
      crmSync: true,
      slaLabel: 'Tech Ops 24/7 ≤ 2 phút',
      summary: 'White-label tên miền riêng, Hybrid RTMP/OBS & đồng bộ CRM trực tiếp.',
      features: {
        cloudDeck4k: true,
        soundboard: true,
        director4Layout: true,
        polls: true,
        vietqr: true,
        virtualBooth: true,
        leadScoring: true,
        aiRecap60s: true,
        viralCard: true,
        speedNetworking: true,
        whiteLabel: true,
        hybridRtmp: true,
        crmSync: true
      }
    }
  };

  var TIER_ORDER = ['lite', 'plus', 'pro', 'maximum'];

  var ROLES = {
    attendee: {
      id: 'attendee',
      name: 'Đại biểu',
      nameEn: 'Attendee',
      shortLabel: 'Đại biểu',
      badgeColor: '#38BDF8',
      defaultName: 'Nguyễn Minh Quân',
      defaultOrg: 'Công ty TNHH Giải pháp Miền Trung',
      defaultTitle: 'Trưởng phòng Chuyển đổi số',
      description: 'Tham dự sân khấu, tương tác Q&A, tải Brochure, kết nối 1:1 và lưu danh thiếp QR.'
    },
    host: {
      id: 'host',
      name: 'Ban tổ chức / Đạo diễn',
      nameEn: 'Host / Director',
      shortLabel: 'BTC / Đạo diễn',
      badgeColor: '#ED4351',
      defaultName: 'Trần Bảo Khánh',
      defaultOrg: 'Ban Điều phối Sự kiện Zonlas',
      defaultTitle: 'Đạo diễn Sân khấu Số',
      description: 'Điều khiển 4 bố cục Live Studio OS, Soundboard Auto-Ducking, Q&A Spotlight, Lucky Draw & phê duyệt AI Recap.'
    },
    speaker: {
      id: 'speaker',
      name: 'Diễn giả',
      nameEn: 'Speaker',
      shortLabel: 'Diễn giả',
      badgeColor: '#F59E0B',
      defaultName: 'TS. Lê Quốc Dũng',
      defaultOrg: 'Viện Nghiên cứu Kinh tế Số',
      defaultTitle: 'Giám đốc Chuyên môn',
      description: 'Điều khiển Cloud Deck 4K, tia Laser trình chiếu, bật/tắt Mic & Cam và trả lời câu hỏi Spotlight.'
    },
    exhibitor: {
      id: 'exhibitor',
      name: 'Nhà tài trợ',
      nameEn: 'Exhibitor / Sponsor',
      shortLabel: 'Nhà tài trợ',
      badgeColor: '#10B981',
      defaultName: 'Phạm Thảo Vy',
      defaultOrg: 'FPT Cloud Enterprise',
      defaultTitle: 'Enterprise Account Lead',
      description: 'Theo dõi Lead Scoring thời gian thực (Hot/Warm/Cold), chat 1:1 với đại biểu và xuất báo cáo CSV.'
    }
  };

  var ZONES = [
    {
      id: 'lobby',
      code: '00',
      name: 'Sảnh 2.5D',
      nameEn: 'Lobby',
      minTier: 'lite',
      pin: null,
      shortDesc: 'Bản đồ không gian sự kiện.',
      occupancyBase: 48
    },
    {
      id: 'main-stage',
      code: '01',
      name: 'Sân khấu',
      nameEn: 'Stage',
      minTier: 'lite',
      pin: { x: '50%', y: '40%' },
      shortDesc: 'Phát sóng 4K & phụ đề trực tiếp.',
      occupancyBase: 194
    },
    {
      id: 'networking',
      code: '02',
      name: 'Kết nối',
      nameEn: 'Network',
      minTier: 'plus',
      pin: { x: '27.5%', y: '35%' },
      shortDesc: 'Phòng họp nhóm & ghép cặp 1:1.',
      occupancyBase: 38
    },
    {
      id: 'partner',
      code: '03',
      name: 'Đối tác',
      nameEn: 'Partners',
      minTier: 'pro',
      pin: { x: '72.5%', y: '35%' },
      shortDesc: 'Gian hàng tài trợ & Lead Scoring.',
      occupancyBase: 34
    },
    {
      id: 'exhibition',
      code: '04',
      name: 'Triển lãm',
      nameEn: 'Expo',
      minTier: 'pro',
      pin: { x: '75%', y: '61%' },
      shortDesc: 'Sản phẩm tương tác 3 góc 2.5D.',
      occupancyBase: 26
    },
    {
      id: 'community',
      code: '05',
      name: 'Cộng đồng',
      nameEn: 'Social',
      minTier: 'pro',
      pin: { x: '25%', y: '61%' },
      shortDesc: 'Thảo luận & Thẻ chia sẻ sự kiện.',
      occupancyBase: 28
    },
    {
      id: 'content',
      code: '06',
      name: 'Thư viện',
      nameEn: 'Library',
      minTier: 'lite',
      pin: { x: '50%', y: '74%' },
      shortDesc: 'Biên bản AI, Transcript & Slides.',
      occupancyBase: 22
    }
  ];

  var BRAND_THEMES = {
    crimson: {
      id: 'crimson',
      name: 'Zonlas Crimson',
      swatch: '#B6112E',
      defaultTicker: 'ON AIR · Hạ tầng Sự kiện Số B2B Zonlas · Kết nối đa điểm cầu 32ms RTT · Tài trợ bởi FPT Cloud & MISA AMIS'
    },
    navy: {
      id: 'navy',
      name: 'FPT Enterprise Navy',
      swatch: '#1D4ED8',
      defaultTicker: 'SPONSORED BY FPT CLOUD ENTERPRISE · Hạ tầng Cloud chuẩn Enterprise cho SME Việt Nam · Giảm 30% chi phí vận hành'
    },
    emerald: {
      id: 'emerald',
      name: 'MISA AMIS Emerald',
      swatch: '#059669',
      defaultTicker: 'MISA AMIS SME × ZONLAS · Quản trị tài chính & nhân sự hợp nhất · Đặt lịch Demo 1:1 tại Phân khu 03'
    }
  };

  var SUBTITLE_LANG_LABELS = {
    vi: 'Tiếng Việt (VI)',
    en: 'English (EN)',
    zh: '中文 (ZH)',
    ja: '日本語 (JA)',
    ko: '한국어 (KO)'
  };

  var I18N = {
    vi: {
      portalTitle: 'Zonlas Sự kiện Số',
      skipToContent: 'Chuyển đến nội dung chính',
      backToPortal: 'Quay lại',
      close: 'Đóng',
      langToggleAria: 'Đổi ngôn ngữ giao diện',
      openStudio: 'Mở phòng thử',
      pricing: 'Các gói dịch vụ',
      pricingModalTitle: 'Bảng giá 4 Gói Dịch vụ Zonlas',
      pricingModalHint: 'Chuyển gói trực tiếp trong bản mẫu để kiểm tra phân quyền.',
      billingMonthly: 'Tháng',
      billingYearly: 'Năm (-16.7%)',
      tryTierPrefix: 'Thử gói ',
      demoConferenceType: 'Hội nghị doanh nghiệp · Bản mô phỏng',
      demoForumTitle: 'Diễn đàn Chuyển đổi số SME',
      demoForumMeta: 'Kết nối đối tác doanh nghiệp miền Trung',
      enterStage: 'Vào sân khấu',
      tryCheckin: 'Thử check-in',
      registerTicket: 'Đăng ký vé',
      programSchedule: 'Lịch chương trình',
      detailsAndSpeakers: 'Chi tiết và diễn giả',
      workshopType: 'Workshop · Đại học Duy Tân',
      workshopTitle: 'Kỹ năng số và định hướng nghề nghiệp',
      openWorkshop: 'Mở workshop',
      agendaAndSpeakers: 'Lịch trình & Diễn giả',
      speakersHeading: 'Diễn giả',
      todayAgendaHeading: 'Lịch trình hôm nay',
      joinRoomTab: 'Vào phòng',
      registerQrTab: 'Đăng ký / Vé QR',
      enterLobby: 'Vào sảnh',
      consentOptIn: 'Đồng ý ghi âm và bật phụ đề AI',
      consentRequiredWarning: 'Vui lòng xác nhận đồng ý trước khi vào phòng.',
      consentToastWarning: 'Vui lòng tick đồng ý ghi âm & phụ đề AI.',
      labelFullName: 'Họ và tên *',
      labelEmail: 'Email *',
      labelOrg: 'Đơn vị / Trường *',
      labelDisplayName: 'Tên hiển thị',
      regMissingFieldsToast: 'Điền đủ Họ tên, Email và Đơn vị.',
      payWithVietqr: 'Thanh toán VietQR',
      getFreeTicket: 'Nhận vé miễn phí',
      confirmSamplePayment: 'Xác nhận thanh toán mẫu',
      checkinAndEnter: 'Check-in & Vào ngay',
      editAction: 'Sửa',
      validTicketBadge: 'Vé hợp lệ',
      payAmountLabel: 'Số tiền',
      payTransferCodeLabel: 'Mã CK',
      payMethodVietqrLabel: 'Ngân hàng',
      payMethodVnpayLabel: 'Cổng thanh toán',
      payMethodMomoLabel: 'Ví điện tử',
      cameraPreview: 'Xem trước camera',
      testMicTitle: 'Kiểm tra Mic thật',
      testCamTitle: 'Kiểm tra Camera thật',
      roleGroupAria: 'Vai trò',
      demoControls: 'Thiết lập demo',
      myTicket: 'Vé QR',
      engage: 'Tương tác',
      leaveRoom: 'Rời phòng',
      lobbyShortcut: 'Bản đồ',
      agendaBtn: 'Lịch trình',
      agendaModalTitle: 'Lịch trình Sự kiện',
      enterStageCta: 'Vào Sân khấu →',
      reopenCta: 'Mở lại ↗',
      audioLabel: 'Tiếng',
      mutedLabel: 'Tắt',
      mainStageHeading: 'Sân khấu chính',
      demoSessionStatus: 'Phiên mô phỏng',
      endedSessionStatus: 'Phiên đã kết thúc',
      mode3gPill: 'Mô phỏng mạng 3G',
      lockedZoneTitle: 'Yêu cầu nâng cấp gói',
      upgradeToPro: 'Mở khóa với gói Pro',
      aiSupportTitle: 'Trợ lý AI',
      demoRoleLabel: 'Vai trò',
      demoTierLabel: 'Gói',
      demo3gOff: 'Mạng 3G',
      demo3gOn: '3G: BẬT',
      demoRecapIdle: 'AI Recap 60s',
      demoRecapRunning: 'Đang tạo Recap...',
      demoReset: 'Reset',
      stageMic: 'Mic',
      stageCamera: 'Camera',
      stageSubtitles: 'Phụ đề',
      stageRaiseHand: 'Giơ tay',
      stageReactions: 'Cảm xúc',
      stageLayout: 'Bố cục ▾',
      stageStudioCtrl: 'Điều phối',
      stageLeadBoard: 'Bảng Lead →',
      drawerTitle: 'Tương tác Trực tiếp'
    },
    en: {
      portalTitle: 'Zonlas Events',
      skipToContent: 'Skip to main content',
      backToPortal: 'Back',
      close: 'Close',
      langToggleAria: 'Switch interface language',
      openStudio: 'Open Studio',
      pricing: 'Pricing',
      pricingModalTitle: 'Zonlas 4-Tier Pricing',
      pricingModalHint: 'Switch tiers directly in this demo to preview permissions.',
      billingMonthly: 'Monthly',
      billingYearly: 'Yearly (-16.7%)',
      tryTierPrefix: 'Try ',
      demoConferenceType: 'B2B Conference · Interactive Demo',
      demoForumTitle: 'SME Digital Transformation Forum',
      demoForumMeta: 'Central Vietnam B2B Partner Summit',
      enterStage: 'Enter Stage',
      tryCheckin: 'Try Check-in',
      registerTicket: 'Register Ticket',
      programSchedule: 'Program Schedule',
      detailsAndSpeakers: 'Details & Speakers',
      workshopType: 'Workshop · Duy Tan University',
      workshopTitle: 'Digital Skills & Career Orientation',
      openWorkshop: 'Open Workshop',
      agendaAndSpeakers: 'Agenda & Speakers',
      speakersHeading: 'Speakers',
      todayAgendaHeading: "Today's Agenda",
      joinRoomTab: 'Join Room',
      registerQrTab: 'Register / QR Ticket',
      enterLobby: 'Enter Lobby',
      consentOptIn: 'Consent to recording & AI live captions',
      consentRequiredWarning: 'Please accept consent before entering the room.',
      consentToastWarning: 'Please check the recording & AI captions consent.',
      labelFullName: 'Full name *',
      labelEmail: 'Email *',
      labelOrg: 'Organization / School *',
      labelDisplayName: 'Display name',
      regMissingFieldsToast: 'Please fill in Full name, Email, and Organization.',
      payWithVietqr: 'Pay with VietQR',
      getFreeTicket: 'Get Free Ticket',
      confirmSamplePayment: 'Confirm Sample Payment',
      checkinAndEnter: 'Check-in & Enter',
      editAction: 'Edit',
      validTicketBadge: 'Valid Ticket',
      payAmountLabel: 'Amount',
      payTransferCodeLabel: 'Transfer Code',
      payMethodVietqrLabel: 'Bank',
      payMethodVnpayLabel: 'Payment Gateway',
      payMethodMomoLabel: 'E-Wallet',
      cameraPreview: 'Camera preview',
      testMicTitle: 'Test real Microphone',
      testCamTitle: 'Test real Camera',
      roleGroupAria: 'Role',
      demoControls: 'Demo Controls',
      myTicket: 'E-Ticket',
      engage: 'Engage',
      leaveRoom: 'Leave',
      lobbyShortcut: 'Map',
      agendaBtn: 'Agenda',
      agendaModalTitle: 'Event Agenda',
      enterStageCta: 'Enter Stage →',
      reopenCta: 'Reopen ↗',
      audioLabel: 'Audio',
      mutedLabel: 'Muted',
      mainStageHeading: 'Main Stage',
      demoSessionStatus: 'Interactive Demo',
      endedSessionStatus: 'Session Ended',
      mode3gPill: '3G Bandwidth Mode',
      lockedZoneTitle: 'Tier upgrade required',
      upgradeToPro: 'Switch to Pro',
      aiSupportTitle: 'AI Support',
      demoRoleLabel: 'Role',
      demoTierLabel: 'Tier',
      demo3gOff: '3G Mode',
      demo3gOn: '3G: ON',
      demoRecapIdle: 'AI Recap 60s',
      demoRecapRunning: 'Generating Recap...',
      demoReset: 'Reset',
      stageMic: 'Mic',
      stageCamera: 'Camera',
      stageSubtitles: 'Captions',
      stageRaiseHand: 'Raise Hand',
      stageReactions: 'React',
      stageLayout: 'Layout ▾',
      stageStudioCtrl: 'Studio',
      stageLeadBoard: 'Lead Board →',
      drawerTitle: 'Live Engagement'
    }
  };

  var EVENTS = {
    b2b_pro: {
      id: 'b2b_pro',
      title: 'Diễn đàn Chuyển đổi số SME & Kết nối Đối tác 2026',
      subtitle: 'Hội nghị B2B thường niên khu vực Miền Trung · Vận hành toàn trình trên Zonlas Studio OS',
      organizer: 'Hiệp hội Doanh nghiệp SME Đà Nẵng × Zonlas',
      badge: 'Gói Pro · 1.999.000 VNĐ/tháng',
      defaultTier: 'pro',
      ticketPrice: '199.000 VNĐ',
      ticketAmount: 199000,
      isPaid: true,
      onlineCount: 342,
      ccuLimitLabel: '342 / 500 CCU',
      subdomain: 'summit.sme-danang.zonlas.live',
      whiteLabelDomain: 'live.smedanang2026.vn',
      dateLabel: '23/11/2026 · 08:30 – 17:00 GMT+7',
      locationLabel: 'Edge SFU Đà Nẵng · TP.HCM · Hà Nội (32ms RTT)',
      overview: 'Giải quyết trực tiếp bài toán chi phí thuê hội trường & rào cản khoảng cách địa lý cho 500 doanh nghiệp SME: kết hợp Sân khấu phát sóng vector 180 Kbps, 3 Gian hàng Đối tác chấm điểm Lead tự động và AI tóm tắt phiên 60 giây.',
      speakers: [
        { id: 'spk1', name: 'TS. Lê Quốc Dũng', title: 'Giám đốc Chuyên môn · Viện Kinh tế Số', session: 'Kiến trúc Hạ tầng Số tiết kiệm 70% chi phí cho SME', initials: 'LD', color: '#B6112E' },
        { id: 'spk2', name: 'Bà Nguyễn Ngọc Bội Tuyền', title: 'VP Giải pháp Doanh nghiệp · FPT Cloud', session: 'Tối ưu Cloud & Bảo mật dữ liệu theo Luật 91/2025/QH15', initials: 'BT', color: '#1D4ED8' },
        { id: 'spk3', name: 'Ông Võ Anh Kha', title: 'Giám đốc Sản phẩm · MISA AMIS SME', session: 'Tự động hóa Tài chính – CRM không gián đoạn vận hành', initials: 'AK', color: '#059669' },
        { id: 'spk4', name: 'Trần Bảo Khánh', title: 'Đạo diễn Sân khấu · Zonlas Studio OS', session: 'Điều phối Phiên thảo luận & Q&A Spotlight', initials: 'BK', color: '#9333EA' }
      ],
      agenda: [
        { time: '08:30 – 09:00', shortTitle: 'Đón khách', shortTitleEn: 'Welcome & Check-in', title: 'Check-in E-Ticket QR & Khám phá Sảnh 2.5D', zone: 'Sảnh 2.5D', status: 'Đã xong' },
        { time: '09:00 – 10:15', shortTitle: 'Trình bày chính', shortTitleEn: 'Keynote Session', title: 'Keynote: Vượt rào cản địa lý & Chi phí sự kiện B2B', zone: 'Sân khấu chính', status: 'Đang phát' },
        { time: '10:15 – 11:30', shortTitle: 'Tọa đàm và kết nối', shortTitleEn: 'Panel & 1:1 Networking', title: 'Tọa đàm Đối tác & Kết nối 1:1 theo nhu cầu SME', zone: 'Kết nối & Đối tác', status: 'Tiếp theo' },
        { time: '14:00 – 16:30', shortTitle: 'Triển lãm và tài liệu', shortTitleEn: '2.5D Expo & AI Recap', title: 'Triển lãm 2.5D & Xuất bản AI Smart Recap 60s', zone: 'Triển lãm & Thư viện', status: 'Chiều nay' }
      ],
      slides: [
        {
          id: 'b2b-s1',
          index: 1,
          tag: '01/06 · TỔNG QUAN',
          title: 'Xóa rào cản Chi phí & Địa lý B2B',
          subtitle: 'Họp đa điểm cầu chuẩn studio ngay trên trình duyệt.',
          diagramType: 'comparison',
          metrics: [
            { label: 'Hội trường truyền thống', value: '420 Tr' },
            { label: 'Hạ tầng Zonlas', value: '2–4 Tr/th' },
            { label: 'Băng thông Slide', value: '180 Kbps' }
          ],
          bullets: [
            'Cắt 75% chi phí di chuyển và thuê địa điểm.',
            'Đo lường Lead chuyển đổi từng đại biểu.'
          ]
        },
        {
          id: 'b2b-s2',
          index: 2,
          tag: '02/06 · CLOUD DECK',
          title: 'Slide 4K Vector sắc nét ở mạng 3G',
          subtitle: 'Tách lớp Slide Vector (<50ms) khỏi luồng video.',
          diagramType: 'architecture',
          metrics: [
            { label: 'Tiết kiệm băng thông', value: '85%' },
            { label: 'Độ trễ chuyển trang', value: '< 50 ms' },
            { label: 'Chất lượng thoại MOS', value: '4.2 / 5' }
          ],
          bullets: [
            'Số liệu tài chính luôn sắc nét khi mạng yếu.',
            'Con trỏ Laser đồng bộ thời gian thực.'
          ]
        },
        {
          id: 'b2b-s3',
          index: 3,
          tag: '03/06 · ÂM THANH',
          title: 'Studio OS & Auto-Ducking -18 dB',
          subtitle: 'Tự hạ nhạc nền khi diễn giả bắt đầu nói.',
          diagramType: 'chart',
          metrics: [
            { label: 'Nén nhạc nền', value: '-18 dB' },
            { label: 'Tốc độ đáp ứng', value: '150 ms' },
            { label: 'Bố cục sân khấu', value: '4 chế độ' }
          ],
          bullets: [
            'Tách riêng kênh giọng nói và nhạc sự kiện.',
            'Chuyển mượt Solo, 1:1, Panel và Spotlight.'
          ]
        },
        {
          id: 'b2b-s4',
          index: 4,
          tag: '04/06 · ĐỐI TÁC',
          title: 'Lead Scoring tự động theo hành vi',
          subtitle: 'Mỗi tương tác tại gian hàng đều thành điểm nóng Sales.',
          diagramType: 'roi',
          metrics: [
            { label: 'Tải Brochure', value: '+15đ' },
            { label: 'Chat 1:1', value: '+20đ' },
            { label: 'Đặt lịch Demo', value: '+35đ' }
          ],
          bullets: [
            'Tự phân tầng Hot (≥50đ), Warm và Cold Lead.',
            'Xuất báo cáo CSV hoặc đồng bộ CRM 1 chạm.'
          ]
        },
        {
          id: 'b2b-s5',
          index: 5,
          tag: '05/06 · TRI THỨC AI',
          title: 'Tóm tắt AI 60s & Bảo mật Dữ liệu',
          subtitle: 'Tuân thủ Luật 91/2025/QH15 & Luật AI 134/2025/QH15.',
          diagramType: 'roadmap',
          metrics: [
            { label: 'Tốc độ tóm tắt', value: '< 60 giây' },
            { label: 'Sai lệch AI', value: '< 3%' },
            { label: 'Kiểm duyệt BTC', value: 'Bắt buộc' }
          ],
          bullets: [
            'Xin Opt-in minh bạch trước khi ghi âm/phụ đề.',
            'Gắn Watermark động bảo vệ tài liệu hậu kỳ.'
          ]
        },
        {
          id: 'b2b-s6',
          index: 6,
          tag: '06/06 · KẾT NỐI',
          title: 'Khám phá toàn bộ 6 Phân khu ngay',
          subtitle: 'Ghé gian hàng đối tác hoặc đặt câu hỏi tại bảng Q&A.',
          diagramType: 'closing',
          metrics: [
            { label: 'Khởi tạo phòng', value: '15 phút' },
            { label: 'Thanh toán vé', value: 'VietQR' },
            { label: 'Hỗ trợ Max SLA', value: '≤ 2 phút' }
          ],
          bullets: [
            'Chuyển nhanh giữa 6 phân khu không gián đoạn.',
            'Mini-Player tự giữ tiếng khi rời Sân khấu.'
          ]
        }
      ],
      subtitles: [
        {
          time: '00:42',
          speaker: 'TS. Lê Quốc Dũng',
          vi: 'Thay vì chi hàng trăm triệu thuê hội trường, doanh nghiệp SME có thể vận hành sự kiện đa điểm cầu ngay trên trình duyệt với băng thông chỉ 180 Kbps.',
          en: 'Instead of spending hundreds of millions on physical venues, SMEs can run multi-hub events right in the browser at just 180 Kbps.',
          zh: '中小企业无需花费数亿租用实体场地，只需180 Kbps带宽即可在浏览器上运行多点连接会议。',
          ja: '中小企業は数億ドンかけて会場を借りる代わりに、わずか180 Kbpsの帯域幅でブラウザ上から多拠点イベントを運営できます。',
          ko: '중소기업은 오프라인 행사장에 수억 동을 쓰는 대신 단 180 Kbps 대역폭으로 브라우저에서 다중 거점 행사를 운영할 수 있습니다.'
        },
        {
          time: '02:14',
          speaker: 'Bà Nguyễn Ngọc Bội Tuyền',
          vi: 'Với Cloud Deck Vector và cơ chế Auto-Ducking -18 dB, ngay cả đại biểu dùng mạng 3G ở khu công nghiệp vẫn đọc rõ từng con số báo cáo tài chính.',
          en: 'With Cloud Deck Vector and -18 dB Auto-Ducking, even delegates on 3G networks in industrial parks can read every financial figure clearly.',
          zh: '凭借 Cloud Deck 矢量演示和 -18 dB 自动闪避技术，即使工业区的 3G 网络用户也能清晰阅读每一项财务数据。',
          ja: 'Cloud Deckベクターと-18 dBオートダッキングにより、工業団地の3G回線でも財務数値がくっきり表示されます。',
          ko: 'Cloud Deck 벡터와 -18 dB 오토 덕킹을 통해 산업단지의 3G 환경에서도 모든 재무 수치를 선명하게 볼 수 있습니다.'
        },
        {
          time: '05:30',
          speaker: 'Ông Võ Anh Kha',
          vi: 'Điểm khác biệt lớn nhất của Zonlas là Lead Scoring tự động: mọi lượt tải Brochure và đặt lịch Demo 1:1 được ghi nhận chuẩn xác cho đội Sales.',
          en: 'Zonlas stands out with automated Lead Scoring: every brochure download and 1:1 demo booking is accurately scored for Sales teams.',
          zh: 'Zonlas 最大的差异化在于自动潜在客户评分：每次手册下载和 1 对 1 演示预约都会精准记录给销售团队。',
          ja: 'Zonlasの最大の強みは自動リードスコアリングです。資料ダウンロードや1対1デモ予約が営業チーム向けに正確にスコア化されます。',
          ko: 'Zonlas의 가장 큰 차별점은 자동 리드 스코어링입니다. 브로셔 다운로드와 1:1 데모 예약이 영업팀을 위해 정확히 점수화됩니다.'
        },
        {
          time: '08:15',
          speaker: 'Trần Bảo Khánh',
          vi: 'Chỉ trong 60 giây sau phiên, AI Smart Recap tổng hợp biên bản có trích dẫn từng diễn giả và chờ Ban tổ chức phê duyệt trước khi xuất bản.',
          en: 'Within 60 seconds after the session, AI Smart Recap compiles speaker-attributed minutes awaiting Organizer approval before publishing.',
          zh: '会议结束后60秒内，AI智能纪要即可生成按发言人区分的摘要，并等待主办方审核发布。',
          ja: 'セッション終了後60秒以内にAIスマートリキャップが話者別の議事録を作成し、主催者の承認後に公開されます。',
          ko: '세션 종료 후 60초 이내에 AI 스마트 리캡이 연사별 요약을 생성하며 주최자 승인 후 게시됩니다.'
        }
      ],
      transcript: [
        { time: '00:42', slideIndex: 0, speaker: 'TS. Lê Quốc Dũng', role: 'Diễn giả chính', text: 'Thay vì chi 420 triệu đồng cho hội trường và đi lại liên tỉnh, doanh nghiệp SME chỉ cần hạ tầng 2–4 triệu/tháng để tổ chức sự kiện B2B chuẩn mực trên Cloud Deck 180 Kbps.', tags: ['Chi phí', 'Cloud Deck', 'SME'] },
        { time: '02:14', slideIndex: 1, speaker: 'Bà Nguyễn Ngọc Bội Tuyền', role: 'FPT Cloud Enterprise', text: 'Khi kết hợp Edge SFU 32ms RTT với FEC+NACK và Auto-Ducking -18 dB, đại biểu tại Đà Nẵng, Quy Nhơn hay khu công nghiệp mạng 3G đều nghe rõ giọng nói và xem slide vector sắc nét.', tags: ['3G Mode', 'Auto-Ducking', 'Bảo mật 91/2025'] },
        { time: '05:30', slideIndex: 3, speaker: 'Ông Võ Anh Kha', role: 'MISA AMIS SME', text: 'Tại Phân khu Đối tác, hành vi tải Brochure (+15đ), chat 1:1 (+20đ) và đặt lịch Demo (+35đ) tự động nâng trạng thái lên Hot Lead (≥50đ), giải quyết triệt để bài toán đo ROI cho nhà tài trợ.', tags: ['Lead Scoring', 'ROI', 'Gian hàng'] },
        { time: '08:15', slideIndex: 4, speaker: 'Trần Bảo Khánh', role: 'Đạo diễn Zonlas', text: 'Ngay khi kết thúc phiên, AI Smart Recap tạo bản nháp trong 60 giây với tỷ lệ sai lệch dưới 3%, giữ nguyên quy trình kiểm duyệt trước khi Ban tổ chức xuất bản và gắn Dynamic Watermark.', tags: ['AI Recap', 'Kiểm duyệt', 'Watermark'] }
      ],
      recap: {
        title: 'Biên bản Điều hành & Tri thức Phiên Keynote 01',
        generatedAt: '23/11/2026 · 10:16 GMT+7',
        hallucinationRate: '1.8%',
        summary: 'Phiên khai mạc thống nhất 3 trụ cột giúp SME Miền Trung cắt giảm 75% chi phí sự kiện mà vẫn tăng 3.4x tỷ lệ chuyển đổi B2B: (1) Trình chiếu Cloud Deck Vector 180 Kbps ổn định trên mạng yếu, (2) Studio OS tách lớp âm thanh Auto-Ducking -18 dB, và (3) Chấm điểm Lead tự động tại Gian hàng Đối tác kết hợp kiểm duyệt AI Recap tuân thủ Luật 91/2025/QH15.',
        speakerHighlights: [
          { speaker: 'TS. Lê Quốc Dũng', quote: 'Chuyển từ tư duy "hội họp trực tuyến" sang "hạ tầng sự kiện đo được ROI" giúp doanh nghiệp duy trì kết nối liên tỉnh quanh năm.', timestamp: '00:42' },
          { speaker: 'Bà Nguyễn Ngọc Bội Tuyền', quote: 'Dữ liệu đại biểu phải được xin phép Opt-in minh bạch ngay tại cổng Check-in theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15.', timestamp: '02:14' },
          { speaker: 'Ông Võ Anh Kha', quote: 'Mỗi lượt tải Brochure +15đ và đặt lịch Demo +35đ giúp bộ phận Sales lọc ngay nhóm Hot Lead trong ngày diễn ra sự kiện.', timestamp: '05:30' }
        ],
        actionItems: [
          { id: 'ai1', owner: 'Ban tổ chức', task: 'Phê duyệt & xuất bản bộ slide Cloud Deck kèm Dynamic Watermark tới 342 đại biểu', deadline: 'Trong ngày 23/11' },
          { id: 'ai2', owner: 'Nhà tài trợ (FPT / MISA / VNPAY)', task: 'Xuất file CSV danh sách Hot Lead (≥50 điểm) để liên hệ tư vấn 1:1 trong 24h', deadline: '24/11/2026' },
          { id: 'ai3', owner: 'Đại biểu SME', task: 'Hoàn tất khảo sát & tải thẻ Viral Social Card chia sẻ chứng nhận tham dự', deadline: '25/11/2026' }
        ]
      },
      partnerBooths: [
        {
          id: 'fpt_cloud',
          name: 'FPT Cloud Enterprise',
          tierBadge: 'Nhà tài trợ Kim cương',
          accent: '#1D4ED8',
          tagline: 'Hạ tầng Điện toán đám mây & AI Factory chuẩn An toàn thông tin cho SME',
          repName: 'Phạm Thảo Vy',
          repTitle: 'Enterprise Account Lead',
          videoTitle: 'Giới thiệu Hạ tầng Cloud Hybrid & Bảo mật 91/2025/QH15',
          videoDuration: '02:45',
          brochureTitle: 'FPT-Cloud-SME-Compliance-2026.pdf',
          brochurePages: [
            { page: 1, heading: 'Tổng quan Hạ tầng FPT Cloud cho SME', body: 'Cung cấp cụm máy chủ đặt tại Data Center Tier III Hà Nội & TP.HCM, độ trễ nội địa < 15ms, hỗ trợ triển khai nhanh ERP, CRM và hệ thống sự kiện trực tuyến.' },
            { page: 2, heading: 'Tuân thủ Luật BVDLCN 91/2025/QH15 & ISO 27017', body: 'Mã hóa dữ liệu tĩnh AES-256, phân vùng lưu trữ tại Việt Nam (Data Residency), nhật ký truy cập bất biến và cơ chế Backup đa vùng tự động.' },
            { page: 3, heading: 'Ưu đãi đặc quyền Đại biểu Diễn đàn SME 2026', body: 'Tặng gói trải nghiệm 15.000.000 VNĐ Cloud Credit trong 3 tháng đầu và gói tư vấn kiến trúc miễn phí 1:1 với chuyên gia giải pháp.' }
          ],
          slots: ['10:30 – 10:50', '11:00 – 11:20', '14:30 – 14:50', '15:30 – 15:50'],
          initialChats: [
            { sender: 'Phạm Thảo Vy (FPT Cloud)', time: '09:12', text: 'Chào anh/chị! Em là Thảo Vy phụ trách tư vấn gói Cloud Credit 15 triệu cho đại biểu SME hôm nay. Anh/chị cần tài liệu tuân thủ 91/2025/QH15 cứ nhấn Xem Brochure nhé.' }
          ]
        },
        {
          id: 'misa_amis',
          name: 'MISA AMIS SME',
          tierBadge: 'Nhà tài trợ Vàng',
          accent: '#059669',
          tagline: 'Nền tảng Quản trị Doanh nghiệp Hợp nhất: Kế toán · Bán hàng · Nhân sự',
          repName: 'Nguyễn Hoàng Nam',
          repTitle: 'Giám đốc Tư vấn Chuyển đổi số',
          videoTitle: 'Demo Hợp nhất Tài chính – CRM – Hóa đơn điện tử trong 3 phút',
          videoDuration: '03:10',
          brochureTitle: 'MISA-AMIS-SME-Digital-Suite-2026.pdf',
          brochurePages: [
            { page: 1, heading: 'Giải bài toán dữ liệu phân mảnh tại SME', body: 'Hơn 72% SME sử dụng rời rạc 4–5 phần mềm kế toán, bảng công và file Excel bán hàng, gây sai lệch báo cáo dòng tiền theo thời gian thực.' },
            { page: 2, heading: 'Hệ sinh thái 40+ ứng dụng trên 1 dữ liệu lõi', body: 'Kết nối trực tiếp AMIS Kế toán, AMIS CRM, AMIS HRM và cổng ký số tập trung, đồng bộ Lead từ Zonlas về phễu bán hàng chỉ sau 1 chạm.' },
            { page: 3, heading: 'Chính sách hỗ trợ SME Miền Trung 2026', body: 'Giảm 25% phí bản quyền năm đầu tiên và tặng 500 hóa đơn điện tử khi đặt lịch Demo 1:1 tại sự kiện.' }
          ],
          slots: ['10:45 – 11:05', '13:30 – 13:50', '15:00 – 15:20'],
          initialChats: [
            { sender: 'Nguyễn Hoàng Nam (MISA)', time: '09:18', text: 'Xin chào quý doanh nghiệp! MISA AMIS có sẵn template đồng bộ danh sách khách hàng từ sự kiện vào CRM, anh/chị muốn xem demo có thể chọn khung giờ ở bên cạnh ạ.' }
          ]
        },
        {
          id: 'vnpay_biz',
          name: 'VNPAY Business',
          tierBadge: 'Nhà tài trợ Vàng',
          accent: '#B6112E',
          tagline: 'Hạ tầng Thanh toán VietQR, Cổng Thu hộ & Hóa đơn Tự động cho Doanh nghiệp',
          repName: 'Lê Minh Tuấn',
          repTitle: 'Trưởng nhóm Giải pháp Doanh nghiệp',
          videoTitle: 'Tự động hóa Đối soát VietQR & Xuất vé sự kiện tức thời',
          videoDuration: '02:18',
          brochureTitle: 'VNPAY-Business-VietQR-Gateway-2026.pdf',
          brochurePages: [
            { page: 1, heading: 'Thanh toán B2B & Vé sự kiện không ma sát', body: 'Tích hợp VietQR động theo từng mã đơn hàng giúp tỷ lệ hoàn tất thanh toán tăng 38% so với chuyển khoản thủ công nhập nội dung.' },
            { page: 2, heading: 'Đối soát tức thời qua Webhook < 2 giây', body: 'Ngay khi đại biểu quét mã ngân hàng, hệ thống kích hoạt E-Ticket QR và gửi biên lai điện tử mà không cần kế toán kiểm tra sao kê.' },
            { page: 3, heading: 'Biểu phí ưu đãi Đối tác Zonlas', body: 'Miễn phí khởi tạo cổng thanh toán và ưu đãi phí giao dịch 0.6% trong 6 tháng đầu cho doanh nghiệp tham dự Diễn đàn.' }
          ],
          slots: ['11:15 – 11:35', '14:00 – 14:20', '16:00 – 16:20'],
          initialChats: [
            { sender: 'Lê Minh Tuấn (VNPAY)', time: '09:24', text: 'Chào anh/chị, toàn bộ luồng thanh toán VietQR tại cổng Check-in sự kiện hôm nay đang chạy qua API đối soát tức thời của VNPAY Business.' }
          ]
        }
      ],
      exhibitionProducts: [
        {
          id: 'zonlas_sfu',
          code: 'MOD-01',
          name: 'Zonlas Edge SFU Mesh',
          category: 'Hạ tầng Truyền dẫn WebRTC',
          tagline: 'Bộ định tuyến media đa điểm cầu tối ưu cho mạng doanh nghiệp & khu công nghiệp Việt Nam.',
          specs: [
            { label: 'Độ trễ trung bình', value: '32 ms RTT (VN Edge)' },
            { label: 'Chịu tải mất gói', value: 'FEC + NACK tới 18% loss' },
            { label: 'Giao thức xuyên tường lửa', value: 'TURN TLS/TCP 443' },
            { label: 'Chuẩn mã hóa', value: 'DTLS-SRTP End-to-End' }
          ],
          angles: {
            front: { title: 'Mặt trước · Cụm Node SFU Miền Trung', detail: '3 Edge Nodes tại Đà Nẵng, Hà Nội, TP.HCM tự động định tuyến người dùng vào điểm gần nhất.', stat: '99.95% Uptime' },
            iso45: { title: 'Góc nghiêng 45° · Lớp Chống rớt mạng 3G', detail: 'Simulcast 3 tầng chất lượng (720p / 360p / Audio-only) tự chuyển mạch trong 300ms không rớt kết nối.', stat: 'MOS 4.2 Audio' },
            architecture: { title: 'Kiến trúc Lõi · Zero-Plugin Browser', detail: 'Chạy thuần trên WebRTC chuẩn W3C, không bắt buộc cài app hay extension trên máy tính công ty bị khóa quyền.', stat: '0% Cài đặt' }
          },
          demoHighlights: ['Kiểm thử chuyển mạch Simulcast 720p → Audio 3G trong 0.3 giây', 'Giám sát băng thông thực tế trên từng đại biểu']
        },
        {
          id: 'cloud_deck_4k',
          code: 'MOD-02',
          name: 'Cloud Deck 4K Vector Engine',
          category: 'Trình chiếu Kỹ thuật số',
          tagline: 'Thay thế Screen Share nặng nề bằng truyền dữ liệu Vector cấu trúc 180 Kbps.',
          specs: [
            { label: 'Băng thông tiêu thụ', value: '180 Kbps (-85% vs Video)' },
            { label: 'Độ phân giải chữ & đồ thị', value: '4K Vector sắc nét tuyệt đối' },
            { label: 'Độ trễ lật trang', value: '< 50 ms đồng bộ toàn phòng' },
            { label: 'Tương tác trực tiếp', value: '4K Laser Pointer & Watermark' }
          ],
          angles: {
            front: { title: 'Mặt trước · Khung Render Vector 4K', detail: 'Render trực tiếp DOM/SVG tại máy người xem giúp văn bản và bảng biểu tài chính không bao giờ bị nhòe.', stat: '180 Kbps' },
            iso45: { title: 'Góc nghiêng 45° · Lớp Đồng bộ Con trỏ', detail: 'Tọa độ tia Laser đỏ của diễn giả được truyền dưới dạng gói JSON 24 bytes thay vì render pixel video.', stat: '< 50ms Sync' },
            architecture: { title: 'Kiến trúc Lõi · Tách kênh Audio/Slide', detail: 'Giữ slide hoạt động độc lập ngay cả khi đường truyền video của diễn giả tạm thời gián đoạn.', stat: '100% Đọc rõ' }
          },
          demoHighlights: ['So sánh trực quan Screen Share 1.8 Mbps vs Cloud Deck 180 Kbps', 'Tia Laser đồng bộ đa thiết bị']
        },
        {
          id: 'ai_recap_engine',
          code: 'MOD-03',
          name: 'Zonlas AI Recap & Moderator',
          category: 'Trí tuệ Nhân tạo Hậu kỳ',
          tagline: 'Gom nhóm Q&A chống lặp & biên tập biên bản đa diễn giả trong 60 giây.',
          specs: [
            { label: 'Tốc độ xử lý Recap', value: '≤ 60 giây sau khi kết thúc' },
            { label: 'Độ chính xác trích dẫn', value: 'Hallucination < 3%' },
            { label: 'Phụ đề đa ngôn ngữ', value: 'VI · EN · ZH · JA · KO' },
            { label: 'Tuân thủ pháp lý', value: 'Luật 91/2025 & 134/2025/QH15' }
          ],
          angles: {
            front: { title: 'Mặt trước · Bộ lọc Q&A Thông minh', detail: 'Phát hiện câu hỏi trùng lặp ngữ nghĩa và gộp thành cụm chủ đề để Ban tổ chức xử lý nhanh.', stat: '-62% Câu trùng' },
            iso45: { title: 'Góc nghiêng 45° · Dòng thời gian Trích dẫn', detail: 'Gắn chặt từng phát biểu với mốc thời gian (00:42, 02:14...) và đúng số trang slide đang chiếu.', stat: '100% Truy vết' },
            architecture: { title: 'Kiến trúc Lõi · Human-in-the-Loop', detail: 'Bản nháp AI luôn nằm ở trạng thái chờ Đạo diễn kiểm duyệt trước khi xuất bản ra Kho nội dung.', stat: 'An toàn B2B' }
          },
          demoHighlights: ['Gom cụm Q&A tự động theo ngữ nghĩa tiếng Việt', 'Kiểm soát xuất bản có Dynamic Watermark']
        }
      ],
      breakrooms: [
        {
          id: 'br-1',
          name: 'Bàn 01 · Tối ưu Chi phí Cloud & SaaS cho SME',
          topic: 'Chia sẻ kinh nghiệm chuyển đổi hạ tầng nội bộ sang mô hình SaaS trả theo nhu cầu',
          capacity: 8,
          hostName: 'Nguyễn Minh Tuấn',
          participants: ['Nguyễn Minh Tuấn', 'Phạm Thảo Vy (FPT)', 'Hoàng Gia Huy', 'Lê Thị Thu Hà']
        },
        {
          id: 'br-2',
          name: 'Bàn 02 · Kết nối Chuỗi cung ứng Miền Trung',
          topic: 'Giao thương trực tiếp giữa nhà sản xuất Đà Nẵng – Quảng Nam và đối tác phân phối',
          capacity: 10,
          hostName: 'Đặng Quốc Bảo',
          participants: ['Đặng Quốc Bảo', 'Võ Anh Kha (MISA)', 'Trần Thanh Tùng']
        },
        {
          id: 'br-3',
          name: 'Bàn 03 · Tuân thủ Luật Dữ liệu 91/2025 & Luật AI 134/2025',
          topic: 'Checklist thực thi Opt-in, lưu trữ dữ liệu và dán nhãn nội dung AI cho doanh nghiệp',
          capacity: 8,
          hostName: 'LS. Trần Mỹ Linh',
          participants: ['LS. Trần Mỹ Linh', 'TS. Lê Quốc Dũng', 'Ngô Văn Hùng']
        }
      ],
      speedProfiles: [
        {
          id: 'sp-1',
          name: 'Trần Hoàng Minh',
          roleTitle: 'Giám đốc Vận hành (COO)',
          org: 'Công ty Logistics Biển Đông',
          email: 'minh.th@biendonglog.vn',
          interests: ['Chuyển đổi số', 'Tài chính & ERP', 'Kết nối Đối tác'],
          seeking: 'Tìm giải pháp hóa đơn tự động và quản lý đội xe đa chi nhánh.'
        },
        {
          id: 'sp-2',
          name: 'Nguyễn Thị Lan Anh',
          roleTitle: 'Trưởng phòng Đào tạo Nội bộ',
          org: 'Tập đoàn Bán lẻ Miền Trung',
          email: 'lananh.hr@retailmt.vn',
          interests: ['Đào tạo Trực tuyến', 'AI & Tự động hóa', 'Chuyển đổi số'],
          seeking: 'Tìm hạ tầng đào tạo 200 nhân sự cửa hàng đồng thời không cần cài app.'
        },
        {
          id: 'sp-3',
          name: 'Đỗ Văn Phúc',
          roleTitle: 'Founder & CEO',
          org: 'Xưởng Sản xuất Bao bì Xanh',
          email: 'phuc.do@baobixanh.vn',
          interests: ['Kết nối Đối tác', 'Tài chính & ERP', 'Thanh toán VietQR'],
          seeking: 'Kết nối nhà phân phối F&B và tư vấn triển khai CRM quản lý đại lý.'
        }
      ],
      initialChat: [
        { id: 'c1', sender: 'Trần Bảo Khánh', role: 'host', time: '09:02', text: 'Chào mừng 342 đại biểu đến với Diễn đàn SME 2026! Mọi người có thể bật phụ đề đa ngôn ngữ hoặc đặt câu hỏi tại tab Q&A bên cạnh.' },
        { id: 'c2', sender: 'Nguyễn Minh Quân', role: 'attendee', time: '09:05', text: 'Âm thanh Auto-Ducking nghe rất tách bạch, slide vector đọc cực kỳ nét dù mình đang dùng 4G trên tàu.' },
        { id: 'c3', sender: 'Phạm Thảo Vy', role: 'exhibitor', time: '09:08', text: 'Gian hàng FPT Cloud tại Phân khu 03 đã mở tài liệu tuân thủ 91/2025/QH15 và slot tư vấn 1:1 sáng nay ạ.' }
      ],
      initialQa: [
        { id: 'q1', author: 'Lê Hoàng Long', org: 'DanaTech SME', time: '09:10', text: 'Nếu đại biểu ở khu công nghiệp dùng mạng 3G yếu thì có bị mất chữ trên slide tài chính không?', votes: 18, clusterId: 'cl-bandwidth', clusterTitle: 'Độ ổn định trên mạng yếu 3G & Cloud Deck', isSpam: false, answered: false },
        { id: 'q2', author: 'Trần Thu Thảo', org: 'Quảng Nam Agro', time: '09:12', text: 'Mạng 3G chập chờn thì slide trình chiếu có bị mờ như Zoom hay vẫn đọc được bảng số liệu?', votes: 11, clusterId: 'cl-bandwidth', clusterTitle: 'Độ ổn định trên mạng yếu 3G & Cloud Deck', isSpam: false, answered: false },
        { id: 'q3', author: 'Vũ Đức Mạnh', org: 'Hải Vân Steel', time: '09:15', text: 'Nhà tài trợ xem được điểm Lead Scoring của khách ghé gian hàng theo thời gian thực hay phải đợi hết sự kiện?', votes: 24, clusterId: 'cl-lead', clusterTitle: 'Đo lường Lead Scoring & Xuất báo cáo', isSpam: false, answered: false },
        { id: 'q4', author: 'Ngô Bảo Ngọc', org: 'VinaRetail', time: '09:16', text: 'Zonlas có hỗ trợ xuất file danh sách khách đã tải Brochure của nhà tài trợ ngay trong phiên không?', votes: 9, clusterId: 'cl-lead', clusterTitle: 'Đo lường Lead Scoring & Xuất báo cáo', isSpam: false, answered: false },
        { id: 'q5', author: 'Account Test 99', org: 'Unknown', time: '09:17', text: 'Nhận voucher giảm giá tiền ảo miễn phí tại link bit.ly/spam-demo!!!', votes: 0, clusterId: 'cl-spam', clusterTitle: 'Tin rác đã lọc', isSpam: true, answered: false }
      ],
      initialPolls: [
        {
          id: 'poll-1',
          question: 'Rào cản lớn nhất khi doanh nghiệp bạn tổ chức hội thảo B2B hiện nay là gì?',
          activeOnStage: false,
          options: [
            { id: 'o1', label: 'Chi phí thuê hội trường & đi lại quá cao', votes: 128 },
            { id: 'o2', label: 'Không đo lường được Lead & ROI sau sự kiện', votes: 96 },
            { id: 'o3', label: 'Khách hàng ngại cài đặt app & hay rớt mạng', votes: 64 }
          ]
        },
        {
          id: 'poll-2',
          question: 'Phân khu nào bạn ưu tiên trải nghiệm tiếp theo sau phiên Keynote?',
          activeOnStage: false,
          options: [
            { id: 'o1', label: '03 · Gian hàng Đối tác (FPT Cloud / MISA / VNPAY)', votes: 114 },
            { id: 'o2', label: '02 · Ghép cặp Speed-Networking 1:1', votes: 89 },
            { id: 'o3', label: '04 · Triển lãm 2.5D & Thư viện AI Recap', votes: 52 }
          ]
        }
      ],
      initialAttendees: [
        { id: 'att-1', name: 'Trần Hoàng Minh', org: 'Logistics Biển Đông', title: 'COO', email: 'minh.th@biendonglog.vn', role: 'attendee', muted: false },
        { id: 'att-2', name: 'Nguyễn Thị Lan Anh', org: 'Tập đoàn Bán lẻ Miền Trung', title: 'Trưởng phòng Đào tạo', email: 'lananh.hr@retailmt.vn', role: 'attendee', muted: false },
        { id: 'att-3', name: 'Đỗ Văn Phúc', org: 'Bao bì Xanh', title: 'Founder & CEO', email: 'phuc.do@baobixanh.vn', role: 'attendee', muted: false },
        { id: 'att-4', name: 'Lê Hoàng Long', org: 'DanaTech SME', title: 'IT Manager', email: 'long.lh@danatech.vn', role: 'attendee', muted: false },
        { id: 'att-5', name: 'Phạm Thảo Vy', org: 'FPT Cloud Enterprise', title: 'Account Lead', email: 'vy.pt@fptcloud.vn', role: 'exhibitor', muted: false }
      ],
      initialLeads: [
        { id: 'lead-1', partnerId: 'fpt_cloud', partnerName: 'FPT Cloud Enterprise', attendeeName: 'Trần Hoàng Minh', org: 'Logistics Biển Đông', email: 'minh.th@biendonglog.vn', actions: ['Xem Video giới thiệu (+10)', 'Tải Brochure PDF (+15)', 'Đặt lịch Demo 1:1 (+35)'], score: 60, status: 'Hot', updatedAt: '09:14' },
        { id: 'lead-2', partnerId: 'misa_amis', partnerName: 'MISA AMIS SME', attendeeName: 'Đỗ Văn Phúc', org: 'Bao bì Xanh', email: 'phuc.do@baobixanh.vn', actions: ['Tải Brochure PDF (+15)', 'Chat 1:1 đại diện (+20)'], score: 35, status: 'Warm', updatedAt: '09:20' },
        { id: 'lead-3', partnerId: 'vnpay_biz', partnerName: 'VNPAY Business', attendeeName: 'Lê Hoàng Long', org: 'DanaTech SME', email: 'long.lh@danatech.vn', actions: ['Tải Brochure PDF (+15)'], score: 15, status: 'Cold', updatedAt: '09:25' }
      ],
      initialCommunityPosts: [
        { id: 'post-1', author: 'Trần Hoàng Minh', org: 'Logistics Biển Đông', time: '09:18', topic: 'Kinh nghiệm vận hành', text: 'Rất ấn tượng với tính năng Cloud Deck 180 Kbps và bảng Lead Scoring trực tiếp. Công ty mình đang cân nhắc dùng gói Pro cho hội nghị đại lý Q1/2027.', likes: 27 },
        { id: 'post-2', author: 'Nguyễn Thị Lan Anh', org: 'Bán lẻ Miền Trung', time: '09:22', topic: 'Đào tạo nội bộ', text: 'Gói Plus 999k có sẵn 5 phòng Breakroom rất vừa vặn cho các buổi đào tạo nhân sự cửa hàng hàng tuần mà không phải ép nhân viên cài thêm ứng dụng.', likes: 19 }
      ]
    },

    dtu_lite: {
      id: 'dtu_lite',
      title: 'Workshop Kỹ năng số & Định hướng Nghề nghiệp — ĐH Duy Tân 2026',
      subtitle: 'Chuỗi đào tạo kỹ năng thực chiến & kết nối doanh nghiệp công nghệ Miền Trung cho sinh viên',
      organizer: 'Đại học Duy Tân (DTU) × Doanh nghiệp Đối tác',
      badge: 'Gói Lite · 299.000 VNĐ/tháng',
      defaultTier: 'lite',
      ticketPrice: 'Miễn phí',
      ticketAmount: 0,
      isPaid: false,
      onlineCount: 68,
      ccuLimitLabel: '68 / 80 CCU',
      subdomain: 'dtu-career.zonlas.live',
      whiteLabelDomain: 'career-live.duytan.edu.vn',
      dateLabel: '23/11/2026 · 14:00 – 16:30 GMT+7',
      locationLabel: 'Hội trường Số DTU · Cơ sở Quang Trung & Hòa Khánh Nam',
      overview: 'Minh họa kịch bản Gói Lite (299.000 VNĐ/tháng): mở khóa Sảnh 2.5D, Sân khấu chính và Thư viện nội dung cho 50–80 sinh viên/giảng viên; các phân khu Kết nối, Gian hàng Đối tác, Triển lãm & Cộng đồng hiển thị khóa nâng cấp rõ ràng (và tự mở khóa ngay khi chuyển sang Plus/Pro trên Demo Bar).',
      speakers: [
        { id: 'dtu-s1', name: 'ThS. Huỳnh Văn Bảo', title: 'Giảng viên Khoa Công nghệ Thông tin · ĐH Duy Tân', session: 'Lộ trình Kỹ năng Số & Portfolio Thực chiến 2026', initials: 'HB', color: '#B6112E' },
        { id: 'dtu-s2', name: 'Chị Võ Thị Minh Thư', title: 'Talent Acquisition Lead · Khu CNC Đà Nẵng', session: 'Doanh nghiệp B2B tìm kiếm gì ở Sinh viên năm cuối?', initials: 'MT', color: '#059669' },
        { id: 'dtu-s3', name: 'Anh Trần Quốc Việt', title: 'Cựu sinh viên DTU · Senior Product Engineer', session: 'Ứng dụng AI có trách nhiệm trong công việc đầu đời', initials: 'QV', color: '#1D4ED8' },
        { id: 'dtu-s4', name: 'Trần Bảo Khánh', title: 'Điều phối viên Workshop · Zonlas', session: 'Hướng dẫn Check-in, Q&A & Kho tài liệu', initials: 'BK', color: '#9333EA' }
      ],
      agenda: [
        { time: '14:00 – 14:15', title: 'Check-in Mã Sinh viên & Opt-in Dữ liệu 91/2025/QH15', zone: 'Cổng Sự kiện', status: 'Đã xong' },
        { time: '14:15 – 15:15', title: 'Workshop: Bộ kỹ năng số & AI chuẩn Doanh nghiệp 2026', zone: 'Sân khấu chính', status: 'Đang phát' },
        { time: '15:15 – 15:50', title: 'Hỏi đáp trực tiếp cùng Nhà tuyển dụng Miền Trung', zone: 'Sân khấu chính', status: 'Tiếp theo' },
        { time: '15:50 – 16:30', title: 'Tra cứu Slide & Tài liệu Hướng nghiệp tại Thư viện', zone: 'Thư viện nội dung', status: 'Cuối phiên' }
      ],
      slides: [
        {
          id: 'dtu-s1',
          index: 1,
          tag: '01/06 · TỔNG QUAN',
          title: 'Nhân sự Số Miền Trung 2026',
          subtitle: 'Học tập đa cơ sở mượt mà chỉ với 180 Kbps.',
          diagramType: 'comparison',
          metrics: [
            { label: 'Nhu cầu kỹ năng số', value: '+34%' },
            { label: 'Sinh viên dự phiên', value: '68/80' },
            { label: 'Băng thông Slide', value: '180 Kbps' }
          ],
          bullets: [
            'Kết nối 2 cơ sở Quang Trung & Hòa Khánh đồng thời.',
            'Chi phí gói Lite chỉ 299.000 VNĐ/tháng cho CLB/Khoa.'
          ]
        },
        {
          id: 'dtu-s2',
          index: 2,
          tag: '02/06 · PORTFOLIO',
          title: 'Portfolio Thực chiến thay CV liệt kê',
          subtitle: '3 yếu tố nhà tuyển dụng xem trong 90 giây.',
          diagramType: 'chart',
          metrics: [
            { label: 'Sản phẩm chạy thật', value: '50%' },
            { label: 'Giải quyết vấn đề', value: '30%' },
            { label: 'Trình bày súc tích', value: '20%' }
          ],
          bullets: [
            'Đưa bài toán, kiến trúc và kết quả đo lường thực tế.',
            'Luôn đính kèm link sản phẩm hoặc video demo ngắn.'
          ]
        },
        {
          id: 'dtu-s3',
          index: 3,
          tag: '03/06 · PHÁP LÝ AI',
          title: 'Dùng AI có trách nhiệm (Luật 134/2025)',
          subtitle: 'Tăng tốc tổng hợp nhưng luôn kiểm chứng đầu ra.',
          diagramType: 'architecture',
          metrics: [
            { label: 'Tốc độ xử lý', value: '3.0x' },
            { label: 'Kiểm chứng người', value: '100%' },
            { label: 'Rò rỉ dữ liệu', value: '0%' }
          ],
          bullets: [
            'Không đưa mã nguồn nội bộ hay dữ liệu riêng tư lên AI công cộng.',
            'Kiểm tra lỗi ảo giác trước khi thuyết trình.'
          ]
        },
        {
          id: 'dtu-s4',
          index: 4,
          tag: '04/06 · KẾT NỐI',
          title: 'Phỏng vấn & Kết nối Mentor 1:1',
          subtitle: 'Giữ liên lạc chuyên nghiệp qua Danh thiếp số QR.',
          diagramType: 'roadmap',
          metrics: [
            { label: 'Giới thiệu bản thân', value: '60s' },
            { label: 'Câu hỏi chuẩn bị', value: '3 câu' },
            { label: 'Follow-up', value: '< 24h' }
          ],
          bullets: [
            'Gắn thế mạnh cá nhân với bài toán doanh nghiệp.',
            'Chuyển sang gói Pro ở thanh Demo để mở Phòng Kết nối.'
          ]
        },
        {
          id: 'dtu-s5',
          index: 5,
          tag: '05/06 · TRẢI NGHIỆM',
          title: 'Học rõ chữ trên Wi-Fi ký túc xá / 3G',
          subtitle: 'Slide Vector không mờ chữ trên điện thoại 4G.',
          diagramType: 'roi',
          metrics: [
            { label: 'Gói Zonlas Lite', value: '299k' },
            { label: 'Sức chứa lớp', value: '50–80' },
            { label: 'Chất lượng Slide', value: '4K Vector' }
          ],
          bullets: [
            'Tương thích laptop cấu hình thấp và smartphone.',
            'Không giật lag khi giảng viên chuyển slide nhanh.'
          ]
        },
        {
          id: 'dtu-s6',
          index: 6,
          tag: '06/06 · TỔNG KẾT',
          title: 'Bước tiếp theo sau Workshop 2026',
          subtitle: 'Tra cứu tài liệu & nâng cấp Demo trải nghiệm đủ 6 khu.',
          diagramType: 'closing',
          metrics: [
            { label: 'Kho tài liệu', value: 'Khu 06' },
            { label: 'Phụ đề Lite', value: 'VI' },
            { label: 'Mở full 6 khu', value: 'Gói Pro' }
          ],
          bullets: [
            'Tìm từ khóa bài giảng trong Thư viện Nội dung.',
            'Gửi câu hỏi tại bảng Q&A bên phải.'
          ]
        }
      ],
      subtitles: [
        {
          time: '00:42',
          speaker: 'ThS. Huỳnh Văn Bảo',
          vi: 'Chào mừng 68 bạn sinh viên ĐH Duy Tân! Hôm nay chúng ta dùng Cloud Deck 180 Kbps để các bạn ở ký túc xá mạng yếu vẫn xem rõ từng dòng code.',
          en: 'Welcome 68 Duy Tan University students! Today we use 180 Kbps Cloud Deck so students on weak dorm Wi-Fi can read every line of code clearly.',
          zh: '欢迎68位维新大学同学！今天我们使用180 Kbps的Cloud Deck，确保宿舍网络较弱的同学也能清晰看到每一行代码。',
          ja: 'ズイタン大学の学生68名の皆さん、ようこそ！本日は180 KbpsのCloud Deckを使用し、寮のWi-Fiが弱くてもコードが鮮明に表示されます。',
          ko: '두이탄 대학교 학생 68명 여러분 환영합니다! 오늘은 180 Kbps Cloud Deck을 사용하여 기숙사 와이파이가 약해도 모든 코드가 선명하게 보입니다.'
        },
        {
          time: '02:14',
          speaker: 'Chị Võ Thị Minh Thư',
          vi: 'Nhà tuyển dụng chỉ dành 90 giây xem CV, nhưng sẽ dừng lại 5 phút nếu bạn có Portfolio sản phẩm thực tế và biết trình bày súc tích.',
          en: 'Recruiters spend only 90 seconds on a CV, but will stay 5 minutes if you have a real product Portfolio and concise presentation.',
          zh: '招聘人员只花90秒看简历，但如果你有真实产品作品集且表达简练，他们会停留5分钟。',
          ja: '採用担当者が履歴書を見る時間はわずか90秒ですが、実動するプロダクトのポートフォリオと簡潔な説明があれば5分間注目してくれます。',
          ko: '채용 담당자는 이력서를 90초만 보지만, 실제 작동하는 제품 포트폴리오와 간결한 발표가 있다면 5분 이상 집중합니다.'
        },
        {
          time: '05:30',
          speaker: 'Anh Trần Quốc Việt',
          vi: 'Hãy dùng AI như người đồng hành tổng hợp kiến thức, nhưng luôn kiểm chứng lại và tuân thủ Luật Dữ liệu 91/2025/QH15.',
          en: 'Use AI as a companion to synthesize knowledge, but always verify outputs and comply with Data Law 91/2025/QH15.',
          zh: '把AI当作整理知识的伙伴，但务必核实输出并遵守第91/2025/QH15号数据保护法。',
          ja: 'AIを知識整理のパートナーとして活用しつつ、必ず出力を検証しデータ保護法91/2025/QH15を遵守しましょう。',
          ko: 'AI를 지식 정리에 활용하되 항상 결과를 검증하고 개인정보보호법 91/2025/QH15를 준수하세요.'
        },
        {
          time: '08:15',
          speaker: 'Trần Bảo Khánh',
          vi: 'Toàn bộ tài liệu và bản ghi chữ đều nằm tại Phân khu 06 Thư viện nội dung. Các bạn có thể nâng cấp gói trên Demo Bar để thử thêm các khu vực khác.',
          en: 'All materials and transcripts are available in Zone 06 Content Library. Switch tiers on the Demo Bar to preview additional zones.',
          zh: '所有资料和文字记录均保存在06号内容库专区。您可以在演示栏切换套餐以预览更多功能。',
          ja: 'すべての資料と文字起こしはゾーン06コンテンツライブラリにあります。デモバーでプランを切り替えて他のゾーンもお試しください。',
          ko: '모든 자료와 자막 기록은 06번 콘텐츠 라이브러리에 있습니다. 데모 바에서 요금제를 전환하여 다른 구역도 체험해 보세요.'
        }
      ],
      transcript: [
        { time: '00:42', slideIndex: 0, speaker: 'ThS. Huỳnh Văn Bảo', role: 'Giảng viên DTU', text: 'Với gói Zonlas Lite 299.000đ/tháng cho quy mô 50–80 sinh viên, khoa có thể tổ chức workshop định kỳ giữa hai cơ sở mà slide vẫn nét 4K vector.', tags: ['Lite 299k', 'DTU', 'Cloud Deck'] },
        { time: '02:14', slideIndex: 1, speaker: 'Chị Võ Thị Minh Thư', role: 'Talent Acquisition', text: 'Sinh viên nên đưa link demo sản phẩm, số liệu đo lường và quy trình xử lý lỗi vào Portfolio thay vì chỉ liệt kê môn học.', tags: ['Portfolio', 'Tuyển dụng', 'Kỹ năng'] },
        { time: '05:30', slideIndex: 2, speaker: 'Anh Trần Quốc Việt', role: 'Senior Engineer', text: 'Tuân thủ Luật AI 134/2025/QH15 và Luật 91/2025/QH15 giúp kỹ sư trẻ tránh rủi ro rò rỉ dữ liệu khách hàng khi làm việc cho doanh nghiệp B2B.', tags: ['Luật AI', 'Bảo mật', 'B2B'] },
        { time: '08:15', slideIndex: 5, speaker: 'Trần Bảo Khánh', role: 'Điều phối viên', text: 'Mọi câu hỏi chưa kịp giải đáp trên sân khấu sẽ được tổng hợp vào Thư viện Nội dung tại Phân khu 06 để sinh viên tra cứu trước kỳ thực tập.', tags: ['Thư viện', 'Thực tập', 'Q&A'] }
      ],
      recap: {
        title: 'Tổng kết Workshop Kỹ năng số & Nghề nghiệp DTU 2026',
        generatedAt: '23/11/2026 · 16:31 GMT+7',
        hallucinationRate: '1.5%',
        summary: 'Workshop trang bị cho 68 sinh viên ĐH Duy Tân 3 năng lực cốt lõi trước kỳ thực tập 2026: xây dựng Portfolio chứng minh kết quả thực tế, sử dụng AI có kiểm chứng theo Luật 134/2025/QH15, và kỹ năng kết nối chuyên nghiệp với doanh nghiệp công nghệ Miền Trung.',
        speakerHighlights: [
          { speaker: 'ThS. Huỳnh Văn Bảo', quote: 'Hạ tầng số nhẹ 180 Kbps giúp sinh viên học tập bình đẳng bất kể chất lượng Wi-Fi phòng trọ.', timestamp: '00:42' },
          { speaker: 'Chị Võ Thị Minh Thư', quote: 'Một sản phẩm demo chạy thật đáng giá hơn mười dòng liệt kê kỹ năng trong CV.', timestamp: '02:14' },
          { speaker: 'Anh Trần Quốc Việt', quote: 'Luôn kiểm tra chéo kết quả từ AI và tuyệt đối không đưa dữ liệu nội bộ lên công cụ bên ngoài.', timestamp: '05:30' }
        ],
        actionItems: [
          { id: 'dtu-ai1', owner: 'Sinh viên DTU', task: 'Cập nhật 1 dự án thực tế kèm số liệu đo lường vào Portfolio cá nhân', deadline: '30/11/2026' },
          { id: 'dtu-ai2', owner: 'Khoa CNTT & Trung tâm Hướng nghiệp', task: 'Xuất bản bộ slide & transcript Workshop lên cổng học liệu DTU', deadline: '24/11/2026' }
        ]
      },
      partnerBooths: [
        {
          id: 'fpt_cloud',
          name: 'FPT Software Đà Nẵng · Fresher Academy',
          tierBadge: 'Đối tác Tuyển dụng',
          accent: '#1D4ED8',
          tagline: 'Chương trình Thực tập sinh Tài năng Cloud & AI cho Sinh viên DTU 2026',
          repName: 'Phạm Thảo Vy',
          repTitle: 'Campus Recruitment Lead',
          videoTitle: 'Một ngày làm việc tại FPT Complex Đà Nẵng',
          videoDuration: '02:30',
          brochureTitle: 'FPT-Fresher-Handbook-DTU-2026.pdf',
          brochurePages: [
            { page: 1, heading: 'Lộ trình Thực tập 12 tuần có lương', body: 'Sinh viên năm 3–4 ĐH Duy Tân tham gia dự án thực tế cùng Senior Mentor tại FPT Complex Đà Nẵng.' },
            { page: 2, heading: 'Các vị trí đang mở tuyển Q1/2027', body: 'Frontend Web/WebRTC, Cloud DevOps, Data Engineering và Business Analyst.' },
            { page: 3, heading: 'Cách ứng tuyển nhanh qua Zonlas', body: 'Đặt lịch phỏng vấn thử 1:1 trực tiếp tại khung giờ bên cạnh để nhận feedback CV.' }
          ],
          slots: ['15:30 – 15:45', '16:00 – 16:15'],
          initialChats: [
            { sender: 'Phạm Thảo Vy', time: '14:20', text: 'Chào các bạn sinh viên DTU! Nếu bạn chuyển Demo Bar lên gói Pro sẽ trải nghiệm được đầy đủ tính năng nộp CV & đặt lịch phỏng vấn thử nhé.' }
          ]
        },
        {
          id: 'misa_amis',
          name: 'MISA · Trung tâm Phát triển Phần mềm',
          tierBadge: 'Đối tác Công nghệ',
          accent: '#059669',
          tagline: 'Học bổng & Chương trình Đào tạo Kỹ sư Giải pháp B2B',
          repName: 'Nguyễn Hoàng Nam',
          repTitle: 'Engineering Manager',
          videoTitle: 'Kiến trúc Microservices phục vụ 300.000+ doanh nghiệp',
          videoDuration: '02:50',
          brochureTitle: 'MISA-Campus-Career-2026.pdf',
          brochurePages: [
            { page: 1, heading: 'Bài toán quy mô lớn tại MISA', body: 'Phát triển nền tảng tài chính – quản trị cho hàng trăm nghìn doanh nghiệp SME trên cả nước.' },
            { page: 2, heading: 'Quyền lợi Thực tập sinh', body: 'Trợ cấp hàng tháng, cơ hội trở thành nhân viên chính thức trước khi tốt nghiệp.' }
          ],
          slots: ['15:45 – 16:00', '16:15 – 16:30'],
          initialChats: []
        },
        {
          id: 'vnpay_biz',
          name: 'VNPAY · Khối Fintech & Thanh toán Số',
          tierBadge: 'Đối tác Fintech',
          accent: '#B6112E',
          tagline: 'Cơ hội Thực tập An toàn thông tin & Cổng thanh toán VietQR',
          repName: 'Lê Minh Tuấn',
          repTitle: 'Tech Lead',
          videoTitle: 'Xây dựng hệ thống xử lý hàng triệu giao dịch QR mỗi ngày',
          videoDuration: '02:15',
          brochureTitle: 'VNPAY-Fintech-Talent-2026.pdf',
          brochurePages: [
            { page: 1, heading: 'Hệ sinh thái Thanh toán Quốc gia', body: 'Tham gia đội ngũ phát triển hạ tầng thanh toán tốc độ cao và chuẩn bảo mật PCI-DSS.' }
          ],
          slots: ['16:00 – 16:15'],
          initialChats: []
        }
      ],
      exhibitionProducts: [
        {
          id: 'dtu_capstone_1',
          code: 'DTU-01',
          name: 'Hệ thống Giám sát Nông nghiệp Thông minh LoRa',
          category: 'Đồ án Sinh viên DTU · IoT',
          tagline: 'Đo độ ẩm đất và tự động tưới tiêu tiết kiệm 40% nước cho vùng rau Hòa Vang.',
          specs: [
            { label: 'Khoảng cách truyền', value: '3.5 km LoRaWAN' },
            { label: 'Thời lượng pin', value: '6 tháng năng lượng mặt trời' },
            { label: 'Độ chính xác cảm biến', value: '98.2%' }
          ],
          angles: {
            front: { title: 'Mặt trước · Trạm Cảm biến Thực địa', detail: 'Vỏ chống nước IP67 lắp đặt tại vườn rau sạch Đà Nẵng.', stat: 'IP67' },
            iso45: { title: 'Góc nghiêng 45° · Bảng điều khiển Web', detail: 'Cảnh báo ngưỡng khô hạn thời gian thực về điện thoại nông dân.', stat: '< 2s Alert' },
            architecture: { title: 'Kiến trúc Lõi · Node -> Gateway -> Cloud', detail: 'Truyền dữ liệu nhẹ MQTT kết hợp mô hình dự báo thời tiết.', stat: '-40% Nước' }
          },
          demoHighlights: ['Xem biểu đồ độ ẩm theo thời gian thực', 'Mô phỏng bật van tưới tự động']
        },
        {
          id: 'zonlas_sfu',
          code: 'MOD-02',
          name: 'Zonlas Cloud Deck 4K (Phiên bản Giáo dục)',
          category: 'Công nghệ Lớp học Số',
          tagline: 'Giúp sinh viên vùng xa đọc rõ công thức toán và mã nguồn chỉ với 180 Kbps.',
          specs: [
            { label: 'Băng thông', value: '180 Kbps' },
            { label: 'Độ trễ', value: '< 50 ms' },
            { label: 'Chi phí gói Lite', value: '299.000 VNĐ/tháng' }
          ],
          angles: {
            front: { title: 'Mặt trước · Khung bài giảng Vector', detail: 'Không mờ chữ khi xem trên điện thoại 4G.', stat: '4K Crisp' },
            iso45: { title: 'Góc nghiêng 45° · Bút Laser Giảng viên', detail: 'Khoanh vùng trực tiếp trên sơ đồ kiến trúc.', stat: '< 50ms' },
            architecture: { title: 'Kiến trúc Lõi · Zero-Install', detail: 'Mở link là học ngay trên trình duyệt di động.', stat: '0 App' }
          },
          demoHighlights: ['Kiểm tra chế độ mạng 3G yếu ngay trên sân khấu']
        },
        {
          id: 'ai_recap_engine',
          code: 'MOD-03',
          name: 'Trợ lý Ôn tập AI Smart Recap',
          category: 'Kho Tri thức Học thuật',
          tagline: 'Tự động trích xuất mốc thời gian và danh sách việc cần làm sau mỗi buổi học.',
          specs: [
            { label: 'Thời gian tóm tắt', value: '60 giây' },
            { label: 'Tìm kiếm từ khóa', value: 'Nhảy đúng mốc giờ' },
            { label: 'Tuân thủ', value: 'Luật 134/2025/QH15' }
          ],
          angles: {
            front: { title: 'Mặt trước · Thanh tìm kiếm Transcript', detail: 'Gõ từ khóa để nhảy ngay đến đoạn giảng viên giải thích.', stat: '00:42 Jump' },
            iso45: { title: 'Góc nghiêng 45° · Checklist Thực hành', detail: 'Danh sách bài tập và hạn nộp rõ ràng cho từng sinh viên.', stat: '100% Rõ' },
            architecture: { title: 'Kiến trúc Lõi · Giảng viên Kiểm duyệt', detail: 'Giảng viên duyệt trước khi phát hành cho cả lớp.', stat: 'Chờ duyệt' }
          },
          demoHighlights: ['Thử tìm từ khóa "Portfolio" trong Phân khu 06']
        }
      ],
      breakrooms: [
        {
          id: 'dtu-br1',
          name: 'Bàn 01 · Sửa CV & Portfolio Ngành Phần mềm',
          topic: 'Review trực tiếp Portfolio GitHub cùng Mentor FPT Software',
          capacity: 6,
          hostName: 'Anh Trần Quốc Việt',
          participants: ['Anh Trần Quốc Việt', 'Nguyễn Minh Quân', 'Lê Thị Mai']
        },
        {
          id: 'dtu-br2',
          name: 'Bàn 02 · Phỏng vấn thử Vị trí Business Analyst',
          topic: 'Thực hành đặt câu hỏi phân tích nghiệp vụ B2B trong 10 phút',
          capacity: 6,
          hostName: 'Chị Võ Thị Minh Thư',
          participants: ['Chị Võ Thị Minh Thư', 'Phạm Văn An']
        }
      ],
      speedProfiles: [
        {
          id: 'dtu-sp1',
          name: 'Chị Võ Thị Minh Thư',
          roleTitle: 'Talent Acquisition Lead',
          org: 'Khu Công nghệ cao Đà Nẵng',
          email: 'thu.vm@dananghightech.vn',
          interests: ['Tuyển dụng Thực tập', 'Portfolio Dự án', 'Kỹ năng Phỏng vấn'],
          seeking: 'Tìm sinh viên năm cuối ngành CNTT & Quản trị kinh doanh số.'
        },
        {
          id: 'dtu-sp2',
          name: 'Anh Trần Quốc Việt',
          roleTitle: 'Senior Product Engineer',
          org: 'Cựu sinh viên DTU K22',
          email: 'viet.tq@alumni-dtu.vn',
          interests: ['WebRTC & Cloud', 'AI có trách nhiệm', 'Định hướng Nghề nghiệp'],
          seeking: 'Mentor 1:1 cho sinh viên làm đồ án tốt nghiệp về sản phẩm SaaS.'
        }
      ],
      initialChat: [
        { id: 'dc1', sender: 'Trần Bảo Khánh', role: 'host', time: '14:05', text: 'Chào mừng 68 bạn sinh viên ĐH Duy Tân! Phiên mẫu này chạy trên Gói Lite (299k) — bạn có thể chuyển sang Pro ở thanh Demo Bar để xem thêm các phân khu nâng cao.' },
        { id: 'dc2', sender: 'Nguyễn Minh Quân', role: 'attendee', time: '14:08', text: 'Em đang xem trên laptop mạng ký túc xá mà slide code vẫn cực kỳ sắc nét ạ!' }
      ],
      initialQa: [
        { id: 'dq1', author: 'Lê Thị Mai (K28-CNTT)', org: 'ĐH Duy Tân', time: '14:18', text: 'Sinh viên năm 3 chưa có kinh nghiệm đi làm thì nên đưa dự án môn học nào vào Portfolio để nổi bật?', votes: 15, clusterId: 'cl-cv', clusterTitle: 'Xây dựng Portfolio khi chưa có kinh nghiệm', isSpam: false, answered: false },
        { id: 'dq2', author: 'Phan Anh Tuấn (K28-Kinh tế)', org: 'ĐH Duy Tân', time: '14:20', text: 'Chưa từng đi thực tập thì viết gì trong CV và Portfolio để nhà tuyển dụng chú ý ạ?', votes: 9, clusterId: 'cl-cv', clusterTitle: 'Xây dựng Portfolio khi chưa có kinh nghiệm', isSpam: false, answered: false },
        { id: 'dq3', author: 'Trần Gia Bảo', org: 'ĐH Duy Tân', time: '14:22', text: 'Lịch phỏng vấn thử cùng FPT và MISA tuần sau đăng ký ở đâu ạ?', votes: 12, clusterId: 'cl-intern', clusterTitle: 'Đăng ký Thực tập & Phỏng vấn thử', isSpam: false, answered: false }
      ],
      initialPolls: [
        {
          id: 'dtu-poll-1',
          question: 'Bạn đang quan tâm mảng nghề nghiệp nào nhất trong kỳ thực tập 2026?',
          activeOnStage: false,
          options: [
            { id: 'o1', label: 'Phát triển Phần mềm / Cloud / AI', votes: 31 },
            { id: 'o2', label: 'Business Analyst / Quản trị Sản phẩm', votes: 22 },
            { id: 'o3', label: 'Digital Marketing & Vận hành B2B', votes: 15 }
          ]
        }
      ],
      initialAttendees: [
        { id: 'datt-1', name: 'Lê Thị Mai', org: 'ĐH Duy Tân · K28 CNTT', title: 'Sinh viên năm 3', email: 'mai.lt@dtu.edu.vn', role: 'attendee', muted: false },
        { id: 'datt-2', name: 'Phan Anh Tuấn', org: 'ĐH Duy Tân · K28 Kinh tế số', title: 'Sinh viên năm 3', email: 'tuan.pa@dtu.edu.vn', role: 'attendee', muted: false },
        { id: 'datt-3', name: 'ThS. Huỳnh Văn Bảo', org: 'Khoa CNTT · ĐH Duy Tân', title: 'Giảng viên', email: 'bao.hv@duytan.edu.vn', role: 'speaker', muted: false }
      ],
      initialLeads: [
        { id: 'dlead-1', partnerId: 'fpt_cloud', partnerName: 'FPT Software Đà Nẵng · Fresher Academy', attendeeName: 'Lê Thị Mai', org: 'ĐH Duy Tân · K28 CNTT', email: 'mai.lt@dtu.edu.vn', actions: ['Tải Brochure PDF (+15)'], score: 15, status: 'Cold', updatedAt: '14:25' }
      ],
      initialCommunityPosts: [
        { id: 'dpost-1', author: 'Lê Thị Mai', org: 'ĐH Duy Tân', time: '14:28', topic: 'Cảm nhận Workshop', text: 'Rất thích chia sẻ về quy tắc 90 giây xem CV và cách trình bày Portfolio sản phẩm chạy thật!', likes: 14 }
      ]
    }
  };

  App.DATA = {
    TIERS: TIERS,
    TIER_ORDER: TIER_ORDER,
    ROLES: ROLES,
    ZONES: ZONES,
    BRAND_THEMES: BRAND_THEMES,
    SUBTITLE_LANG_LABELS: SUBTITLE_LANG_LABELS,
    I18N: I18N,
    EVENTS: EVENTS
  };
})(window.ZonlasApp = window.ZonlasApp || {});
