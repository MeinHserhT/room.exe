import type {
  CameraPreset,
  CornerId,
  DoorSwing,
  IssueCode,
  IssueSeverity,
  LightingMood,
  Locale,
  OpeningKind,
  WallSide,
} from './geometry/types';

export interface IssueCopy {
  title: string;
  description: string;
}

export interface Translations {
  app: {
    brand: string;
    pageTitle: string;
    modeRoom: string;
    modeDesk: string;
  };
  common: {
    save: string;
    cancel: string;
    close: string;
    delete: string;
    duplicate: string;
    add: string;
    apply: string;
    reset: string;
    edit: string;
    copy: string;
    copied: string;
    search: string;
    none: string;
    optional: string;
    confirm: string;
    done: string;
    items: string;
    variants: string;
  };
  topBar: {
    projectNameLabel: string;
    projectNamePlaceholder: string;
    templates: string;
    roomConfig: string;
    variantsLabel: string;
    addVariant: string;
    duplicateVariant: string;
    renameVariant: string;
    deleteVariant: string;
    maxVariantsHint: string;
    undo: string;
    redo: string;
    unitLabel: string;
    unitMetric: string;
    unitImperial: string;
    currencyLabel: string;
    currencyVnd: string;
    currencyUsd: string;
    languageLabel: string;
    themeToggle: string;
    themeLight: string;
    themeDark: string;
    budget: string;
    share: string;
    exportPng: string;
    snapshot3d: string;
    shortcuts: string;
  };
  catalog: {
    title: string;
    furnitureTab: string;
    finishesTab: string;
    upload3dTab: string;
    collapseDrawer: string;
    expandDrawer: string;
    openDock: string;
    closeDock: string;
    scrollLeft: string;
    scrollRight: string;
    quickAddCustom: string;
    searchPlaceholder: string;
    allCategories: string;
    noResults: string;
    clearSearch: string;
    clickToAddHint: string;
    openingsSection: string;
    addDoor: string;
    addWindow: string;
    addOutlet: string;
    customItemSection: string;
    customNameLabel: string;
    customNamePlaceholder: string;
    customWidthLabel: string;
    customDepthLabel: string;
    customHeightLabel: string;
    customColorLabel: string;
    addCustomItem: string;
    defaultCustomLabel: string;
  };
  finishes: {
    roomStyleSection: string;
    floorFinishLabel: string;
    wallFinishLabel: string;
    openingsLabel: string;
  };
  customModel: {
    title: string;
    uploadButton: string;
    dropzoneHint: string;
    supportedFormats: string;
    modelNameLabel: string;
    modelNamePlaceholder: string;
    widthLabel: string;
    depthLabel: string;
    heightLabel: string;
    placeInRoom: string;
    uploading: string;
    replaceFile: string;
    libraryTitle: string;
    emptyLibrary: string;
    errorWrongFileType: string;
    errorFileTooLarge: string;
    errorLoadFailed: string;
    localOnlyNotice: string;
    missingLocalModel: string;
  };
  quickSwap: {
    title: string;
    styleVariantLabel: string;
    sameCategoryLabel: string;
    colorLabel: string;
    detailsAndSize: string;
    heightLabel: string;
    deselect: string;
    rotate90: string;
    duplicate: string;
    delete: string;
    lock: string;
    unlock: string;
    wallMountLabel: string;
    mountHeightLabel: string;
    mountPresetLow: string;
    mountPresetEye: string;
    mountPresetHigh: string;
  };
  inspector: {
    title: string;
    roomOverview: string;
    editRoom: string;
    shapeLabel: string;
    shapeRect: string;
    shapeLShape: string;
    dimensionsLabel: string;
    floorAreaLabel: string;
    furnitureAreaLabel: string;
    occupancyLabel: string;
    itemCountLabel: string;
    openingCountLabel: string;
    selectedItem: string;
    selectedOpening: string;
    nameLabel: string;
    widthLabel: string;
    depthLabel: string;
    heightLabel: string;
    styleVariantLabel: string;
    rotationLabel: string;
    rotate90: string;
    positionLabel: string;
    xLabel: string;
    yLabel: string;
    clearanceSection: string;
    clearanceFront: string;
    clearanceBack: string;
    clearanceLeft: string;
    clearanceRight: string;
    colorLabel: string;
    budgetSection: string;
    priceLabel: string;
    pricePlaceholder: string;
    linkLabel: string;
    linkPlaceholder: string;
    invalidLinkError: string;
    openLink: string;
    noteLabel: string;
    notePlaceholder: string;
    lockPosition: string;
    unlockPosition: string;
    nonBlockingLabel: string;
    duplicateItem: string;
    deleteItem: string;
    openingKindLabel: string;
    openingWallLabel: string;
    openingOffsetLabel: string;
    openingWidthLabel: string;
    openingSwingLabel: string;
    deleteOpening: string;
    wallNames: Record<WallSide, string>;
    swingNames: Record<DoorSwing, string>;
    openingKindNames: Record<OpeningKind, string>;
    issuesSection: string;
    noIssues: string;
    errorsLabel: string;
    warningsLabel: string;
  };
  issues: {
    severity: Record<IssueSeverity, string>;
    codes: Record<IssueCode, IssueCopy>;
    measuredGapPrefix: string;
    recommendedWalkway: string;
  };
  roomConfig: {
    title: string;
    subtitle: string;
    shapeLabel: string;
    rectOption: string;
    lShapeOption: string;
    widthLabel: string;
    heightLabel: string;
    cutCornerLabel: string;
    cutWidthLabel: string;
    cutHeightLabel: string;
    cornerNames: Record<CornerId, string>;
    previewAreaLabel: string;
    validationMinSize: string;
    validationCutTooLarge: string;
    applyButton: string;
  };
  budget: {
    title: string;
    subtitle: string;
    currencyLabel: string;
    currencyNote: string;
    colItem: string;
    colSize: string;
    colQty: string;
    colUnitPrice: string;
    colSubtotal: string;
    colLink: string;
    totalLabel: string;
    pricedSummary: string;
    emptyTitle: string;
    emptyDescription: string;
    copyMarkdown: string;
    copyCsv: string;
    visitLink: string;
    unpriced: string;
  };
  templates: {
    title: string;
    subtitle: string;
    useTemplate: string;
    replaceNotice: string;
  };
  exportModal: {
    title: string;
    subtitle: string;
    title3d: string;
    subtitle3d: string;
    postcardFrame: string;
    showRoomInfo: string;
    captureButton: string;
    previewAlt3d: string;
    scaleLabel: string;
    scale2x: string;
    scale3x: string;
    themeLabel: string;
    themeLight: string;
    themeDark: string;
    includeGrid: string;
    includeClearance: string;
    includeDimensions: string;
    includeLegend: string;
    downloadPng: string;
    copyImage: string;
    exporting: string;
    previewAlt: string;
    copyNotSupported: string;
  };
  scene3d: {
    loadingTitle: string;
    loadingHint: string;
    dragHint: string;
    dragHintMobile: string;
    tools: {
      arrange: string;
      orbit: string;
    };
    orbitLeft90: string;
    orbitRight90: string;
    lightingMoodLabel: string;
    lightingMoods: Record<LightingMood, string>;
    cameraLabel: string;
    cameraPresets: Record<CameraPreset, string>;
    resetCamera: string;
    toggleDimensions: string;
    toggleIssues: string;
    webglUnavailableTitle: string;
    webglUnavailableHint: string;
  };
  canvas: {
    zoomIn: string;
    zoomOut: string;
    fitToScreen: string;
    toggleGrid: string;
    toggleClearance: string;
    toggleMeasurements: string;
    toggleIssues: string;
    issuesCountAria: string;
    emptyRoomTitle: string;
    emptyRoomHint: string;
    panHint: string;
    snapOffHint: string;
    lockedLabel: string;
  };
  mobile: {
    catalogTab: string;
    inspectorTab: string;
    menuTab: string;
    toolsSection: string;
    preferencesSection: string;
    closeSheet: string;
  };
  shortcuts: {
    title: string;
    undo: string;
    redo: string;
    rotate: string;
    duplicate: string;
    delete: string;
    nudge: string;
    nudgeFast: string;
    deselect: string;
    fitToScreen: string;
    pan: string;
    disableSnap: string;
    cameraDiorama: string;
    cameraEyeLevel: string;
    cameraTopDown: string;
    cycleMood: string;
    cycleGridStep: string;
  };
  gridControls: {
    buttonAria: string;
    popoverTitle: string;
    stepLabel: string;
    fullRoomLabel: string;
    localOnlyHint: string;
    shortcutHint: string;
    stepToast: (step: number) => string;
  };
  surfaceControls: {
    layerLabel: string;
    onSurface: string;
    onFloor: string;
    placedOn: (name: string, cm: number) => string;
    tuckedUnder: (name: string) => string;
    altToggleHint: string;
    cannotSwitchLayer: string;
  };
  toasts: {
    linkCopied: string;
    linkCopyFailed: string;
    hashLoaded: string;
    hashInvalid: string;
    templateLoaded: string;
    variantAdded: string;
    variantDuplicated: string;
    variantDeleted: string;
    maxVariantsReached: string;
    cannotDeleteLastVariant: string;
    itemAdded: string;
    itemDuplicated: string;
    itemDeleted: string;
    openingAdded: string;
    openingDeleted: string;
    pngDownloaded: string;
    pngCopied: string;
    pngCopyFailed: string;
    pngExportFailed: string;
    markdownCopied: string;
    csvCopied: string;
    copyFailed: string;
    storageQuotaWarning: string;
    styleUpdated: string;
    itemSwapped: string;
    roomStyleUpdated: string;
    customModelAdded: string;
    snapshotDownloaded: string;
    snapshotCopied: string;
  };
  confirmations: {
    deleteVariant: string;
    replaceWithTemplate: string;
  };
  tileGrid: {
    tileUnit: string;
    cellSizeLabel: string;
    footprintLabel: string;
    floorGridLabel: string;
    dropBlockedOccupied: string;
    dropBlockedOutOfBounds: string;
    dropBlockedDoor: string;
    rotateBlocked: string;
    placeNoSpace: string;
    wallBlockedOpening: string;
    wallNoSpace: string;
    wallBadge: string;
    dragTileHint: string;
    roomGridSummary: (cols: number, rows: number) => string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  vi: {
    app: {
      brand: 'room.exe',
      pageTitle: 'room.exe | Thiết kế phòng 3D theo kích thước thật',
      modeRoom: 'Phòng ở',
      modeDesk: 'Góc bàn',
    },
    common: {
      save: 'Lưu',
      cancel: 'Hủy',
      close: 'Đóng',
      delete: 'Xóa',
      duplicate: 'Nhân bản',
      add: 'Thêm',
      apply: 'Áp dụng',
      reset: 'Đặt lại',
      edit: 'Sửa',
      copy: 'Sao chép',
      copied: 'Đã sao chép',
      search: 'Tìm kiếm',
      none: 'Không có',
      optional: 'Tùy chọn',
      confirm: 'Xác nhận',
      done: 'Xong',
      items: 'món đồ',
      variants: 'phương án',
    },
    topBar: {
      projectNameLabel: 'Tên bản vẽ',
      projectNamePlaceholder: 'Đặt tên bản vẽ...',
      templates: 'Mẫu phòng',
      roomConfig: 'Kích thước phòng',
      variantsLabel: 'Phương án bố trí',
      addVariant: 'Thêm phương án trống',
      duplicateVariant: 'Nhân bản phương án',
      renameVariant: 'Đổi tên phương án',
      deleteVariant: 'Xóa phương án',
      maxVariantsHint: 'Tối đa 5 phương án',
      undo: 'Hoàn tác',
      redo: 'Làm lại',
      unitLabel: 'Đơn vị đo',
      unitMetric: 'cm',
      unitImperial: 'in',
      currencyLabel: 'Tiền tệ',
      currencyVnd: 'VND',
      currencyUsd: 'USD',
      languageLabel: 'Ngôn ngữ',
      themeToggle: 'Đổi giao diện sáng tối',
      themeLight: 'Sáng',
      themeDark: 'Tối',
      budget: 'Chi phí',
      share: 'Chia sẻ',
      exportPng: 'Xuất PNG',
      snapshot3d: 'Chụp ảnh 3D',
      shortcuts: 'Phím tắt',
    },
    catalog: {
      title: 'Thư viện đồ',
      furnitureTab: 'Nội thất',
      finishesTab: 'Sàn & tường',
      upload3dTab: 'Tải .glb',
      collapseDrawer: 'Thu gọn thư viện',
      expandDrawer: 'Mở thư viện',
      openDock: 'Mở thanh đồ vật',
      closeDock: 'Thu gọn thanh đồ vật',
      scrollLeft: 'Cuộn trái',
      scrollRight: 'Cuộn phải',
      quickAddCustom: 'Tạo khối tùy chỉnh',
      searchPlaceholder: 'Tìm bàn, màn hình, đèn, cây...',
      allCategories: 'Tất cả',
      noResults: 'Không tìm thấy món đồ phù hợp.',
      clearSearch: 'Xóa từ khóa',
      clickToAddHint: 'Bấm để đặt vào phòng',
      openingsSection: 'Cửa & ổ điện',
      addDoor: 'Cửa ra vào',
      addWindow: 'Cửa sổ',
      addOutlet: 'Ổ cắm điện',
      customItemSection: 'Tạo đồ tùy chỉnh',
      customNameLabel: 'Tên món đồ',
      customNamePlaceholder: 'Ví dụ: Kệ góc, máy lọc khí',
      customWidthLabel: 'Rộng',
      customDepthLabel: 'Sâu',
      customHeightLabel: 'Cao',
      customColorLabel: 'Màu hiển thị',
      addCustomItem: 'Thêm vào bản vẽ',
      defaultCustomLabel: 'Đồ tùy chỉnh',
    },
    finishes: {
      roomStyleSection: 'Phong cách phòng',
      floorFinishLabel: 'Chất liệu sàn',
      wallFinishLabel: 'Màu tường',
      openingsLabel: 'Cửa & ổ điện',
    },
    customModel: {
      title: 'Tải mô hình 3D (.glb)',
      uploadButton: 'Chọn file 3D từ máy',
      dropzoneHint: 'Kéo thả file .glb hoặc .gltf vào đây, hoặc bấm để chọn',
      supportedFormats: 'Hỗ trợ .glb, .gltf <= 25 MB',
      modelNameLabel: 'Tên mô hình',
      modelNamePlaceholder: 'Ví dụ: Đèn sàn, kệ máy ảnh',
      widthLabel: 'Rộng',
      depthLabel: 'Sâu',
      heightLabel: 'Cao',
      placeInRoom: 'Đặt vào phòng',
      uploading: 'Đang nạp mô hình 3D...',
      replaceFile: 'Chọn file khác',
      libraryTitle: 'Mô hình đã tải trong phiên này',
      emptyLibrary: 'Chưa có mô hình 3D nào được tải lên.',
      errorWrongFileType: 'Định dạng không hỗ trợ. Hãy chọn file .glb hoặc .gltf.',
      errorFileTooLarge: 'Dung lượng file vượt quá 25 MB. Hãy chọn mô hình nhẹ hơn.',
      errorLoadFailed: 'Không thể đọc mô hình 3D này. File có thể bị lỗi hoặc thiếu tài nguyên đính kèm.',
      localOnlyNotice: 'Mô hình 3D tải lên chỉ lưu cục bộ trên trình duyệt này và sẽ không đi kèm khi chia sẻ đường dẫn.',
      missingLocalModel: 'Mô hình cục bộ chưa có trên thiết bị này',
    },
    quickSwap: {
      title: 'Đổi nhanh',
      styleVariantLabel: 'Đổi kiểu dáng',
      sameCategoryLabel: 'Đổi mẫu cùng loại',
      colorLabel: 'Màu sắc',
      detailsAndSize: 'Chi tiết & kích thước',
      heightLabel: 'Chiều cao',
      deselect: 'Bỏ chọn',
      rotate90: 'Xoay 90°',
      duplicate: 'Nhân bản',
      delete: 'Xóa',
      lock: 'Khóa',
      unlock: 'Mở khóa',
      wallMountLabel: 'Gắn trên tường',
      mountHeightLabel: 'Độ cao so với sàn',
      mountPresetLow: 'Thấp',
      mountPresetEye: 'Tầm mắt',
      mountPresetHigh: 'Cao',
    },
    inspector: {
      title: 'Thuộc tính',
      roomOverview: 'Thông số phòng',
      editRoom: 'Sửa phòng',
      shapeLabel: 'Kiểu phòng',
      shapeRect: 'Chữ nhật',
      shapeLShape: 'Chữ L',
      dimensionsLabel: 'Kích thước',
      floorAreaLabel: 'Diện tích sàn',
      furnitureAreaLabel: 'Diện tích đồ',
      occupancyLabel: 'Tỷ lệ lấp đầy',
      itemCountLabel: 'Số món đồ',
      openingCountLabel: 'Cửa & ổ cắm',
      selectedItem: 'Món đồ đang chọn',
      selectedOpening: 'Cửa / ổ cắm đang chọn',
      nameLabel: 'Tên hiển thị',
      widthLabel: 'Rộng',
      depthLabel: 'Sâu',
      heightLabel: 'Chiều cao',
      styleVariantLabel: 'Kiểu dáng',
      rotationLabel: 'Góc xoay',
      rotate90: 'Xoay 90°',
      positionLabel: 'Vị trí',
      xLabel: 'Trục X',
      yLabel: 'Trục Y',
      clearanceSection: 'Vùng mở & chừa trống',
      clearanceFront: 'Phía trước',
      clearanceBack: 'Phía sau',
      clearanceLeft: 'Bên trái',
      clearanceRight: 'Bên phải',
      colorLabel: 'Màu nền',
      budgetSection: 'Dự toán & liên kết mua',
      priceLabel: 'Giá dự kiến',
      pricePlaceholder: '0',
      linkLabel: 'Link sản phẩm',
      linkPlaceholder: 'https://...',
      invalidLinkError: 'Chỉ chấp nhận đường dẫn bắt đầu bằng http:// hoặc https://.',
      openLink: 'Mở trang sản phẩm',
      noteLabel: 'Ghi chú',
      notePlaceholder: 'Kích thước thực tế, màu gỗ, cửa hàng...',
      lockPosition: 'Khóa vị trí',
      unlockPosition: 'Mở khóa vị trí',
      nonBlockingLabel: 'Đặt dưới đồ khác (thảm)',
      duplicateItem: 'Nhân bản',
      deleteItem: 'Xóa món này',
      openingKindLabel: 'Loại',
      openingWallLabel: 'Cạnh tường',
      openingOffsetLabel: 'Cách đầu tường',
      openingWidthLabel: 'Độ rộng',
      openingSwingLabel: 'Hướng mở cửa',
      deleteOpening: 'Xóa chi tiết này',
      wallNames: {
        top: 'Tường trên',
        right: 'Tường phải',
        bottom: 'Tường dưới',
        left: 'Tường trái',
        'inner-h': 'Tường góc ngang',
        'inner-v': 'Tường góc dọc',
      },
      swingNames: {
        'in-left': 'Mở vào, bản lề trái',
        'in-right': 'Mở vào, bản lề phải',
        'out-left': 'Mở ra, bản lề trái',
        'out-right': 'Mở ra, bản lề phải',
      },
      openingKindNames: {
        door: 'Cửa ra vào',
        window: 'Cửa sổ',
        outlet: 'Ổ cắm điện',
      },
      issuesSection: 'Kiểm tra không gian',
      noIssues: 'Bố cục hợp lý, không phát hiện cấn đồ hay lối đi hẹp.',
      errorsLabel: 'lỗi',
      warningsLabel: 'cảnh báo',
    },
    issues: {
      severity: {
        error: 'Lỗi',
        warning: 'Cảnh báo',
      },
      codes: {
        OUT_OF_BOUNDS: {
          title: 'Vượt ngoài tường phòng',
          description: 'Món đồ đang nằm tràn ra ngoài phạm vi mặt bằng phòng.',
        },
        ITEM_OVERLAP: {
          title: 'Hai món đồ bị đè nhau',
          description: 'Hai món đồ đang chiếm cùng vị trí trên mặt sàn.',
        },
        DOOR_SWING_BLOCKED: {
          title: 'Chắn vòng cung mở cửa',
          description: 'Món đồ nằm trong vùng quét cánh cửa, gây vướng khi mở.',
        },
        CLEARANCE_BLOCKED: {
          title: 'Bị chắn vùng thao tác',
          description: 'Vùng mở cánh tủ hoặc lùi ghế đang bị tường hay món đồ khác chắn.',
        },
        NARROW_WALKWAY: {
          title: 'Lối đi hẹp dưới 60 cm',
          description: 'Khoảng hở quá hẹp để đi lại thoải mái. Nên chừa từ 60 cm trở lên hoặc kê sát tường.',
        },
      },
      measuredGapPrefix: 'Đo được',
      recommendedWalkway: 'Nên rộng từ 60 cm trở lên',
    },
    roomConfig: {
      title: 'Kích thước mặt bằng phòng',
      subtitle: 'Nhập kích thước lọt lòng thực tế. Bản vẽ luôn tính theo tỷ lệ 1:1.',
      shapeLabel: 'Hình dạng phòng',
      rectOption: 'Phòng chữ nhật',
      lShapeOption: 'Phòng chữ L',
      widthLabel: 'Chiều ngang tổng',
      heightLabel: 'Chiều dài tổng',
      cutCornerLabel: 'Góc khuyết (WC / cột)',
      cutWidthLabel: 'Chiều ngang phần khuyết',
      cutHeightLabel: 'Chiều dài phần khuyết',
      cornerNames: {
        tl: 'Trên trái',
        tr: 'Trên phải',
        bl: 'Dưới trái',
        br: 'Dưới phải',
      },
      previewAreaLabel: 'Diện tích sàn ước tính',
      validationMinSize: 'Kích thước phòng cần từ 150 cm đến 1200 cm.',
      validationCutTooLarge: 'Phần khuyết từ 50 cm trở lên và chừa tối thiểu 75 cm cho tường còn lại.',
      applyButton: 'Cập nhật phòng',
    },
    budget: {
      title: 'Bảng dự toán chi phí',
      subtitle: 'Danh sách nội thất trong phương án hiện tại.',
      currencyLabel: 'Đơn vị tiền tệ',
      currencyNote: 'Chỉ đổi định dạng hiển thị, không tự quy đổi tỷ giá.',
      colItem: 'Món đồ',
      colSize: 'Kích thước',
      colQty: 'SL',
      colUnitPrice: 'Đơn giá',
      colSubtotal: 'Thành tiền',
      colLink: 'Liên kết',
      totalLabel: 'Tổng dự toán',
      pricedSummary: 'Đã nhập giá',
      emptyTitle: 'Chưa có món đồ nào trong phương án này',
      emptyDescription: 'Thêm đồ nội thất vào phòng và nhập giá ở bảng Thuộc tính để xem tổng chi phí.',
      copyMarkdown: 'Chép Markdown',
      copyCsv: 'Chép CSV',
      visitLink: 'Mở link',
      unpriced: 'Chưa nhập',
    },
    templates: {
      title: 'Mẫu mặt bằng phòng',
      subtitle: 'Chọn một bản vẽ gợi ý để kê thử ngay hoặc mở phòng trống.',
      useTemplate: 'Mở mẫu này',
      replaceNotice: 'Mở mẫu mới sẽ thay bản vẽ đang xem. Bạn vẫn có thể Hoàn tác nếu cần.',
    },
    exportModal: {
      title: 'Xuất ảnh bản vẽ PNG',
      subtitle: 'Tạo ảnh độ phân giải cao kèm tên phương án và kích thước để gửi hoặc lưu.',
      title3d: 'Chụp ảnh 3D',
      subtitle3d: 'Lưu góc nhìn 3D hiện tại thành ảnh sắc nét để gửi hoặc lưu làm kỷ niệm.',
      postcardFrame: 'Khung ảnh bưu thiếp',
      showRoomInfo: 'Hiển thị thông tin phòng',
      captureButton: 'Chụp ảnh 3D',
      previewAlt3d: 'Xem trước ảnh chụp phòng 3D',
      scaleLabel: 'Độ nét ảnh',
      scale2x: '2x (Gửi tin nhắn)',
      scale3x: '3x (In ấn / phóng to)',
      themeLabel: 'Nền bản vẽ',
      themeLight: 'Sáng',
      themeDark: 'Tối',
      includeGrid: 'Hiện lưới tọa độ',
      includeClearance: 'Hiện vùng mở tủ & cánh cửa',
      includeDimensions: 'Hiện kích thước tường và đồ',
      includeLegend: 'Kèm khung tiêu đề và thông số phòng',
      downloadPng: 'Tải ảnh PNG',
      copyImage: 'Sao chép ảnh',
      exporting: 'Đang tạo ảnh...',
      previewAlt: 'Xem trước bản vẽ xuất PNG',
      copyNotSupported: 'Trình duyệt hiện tại không hỗ trợ sao chép ảnh trực tiếp. Hãy dùng nút Tải ảnh PNG.',
    },
    scene3d: {
      loadingTitle: 'Đang dựng căn phòng 3D...',
      loadingHint: 'Chuẩn bị ánh sáng, nội thất và tỷ lệ thực tế',
      dragHint: 'Kéo nền hoặc giữ Space xoay 360° · Q/E xoay 90° · G đổi bước lưới (5/10/25 cm)',
      dragHintMobile: 'Chạm đồ để chọn & kéo · Kéo nền để xoay 360°',
      tools: {
        arrange: 'Kéo đồ',
        orbit: 'Xoay góc',
      },
      orbitLeft90: 'Xoay góc phòng sang trái 90°',
      orbitRight90: 'Xoay góc phòng sang phải 90°',
      lightingMoodLabel: 'Ánh sáng',
      lightingMoods: {
        morning: 'Sáng',
        afternoon: 'Chiều',
        night: 'Đêm',
      },
      cameraLabel: 'Góc nhìn',
      cameraPresets: {
        diorama: 'Diorama',
        'eye-level': 'Tầm mắt',
        'top-down': 'Từ trên',
      },
      resetCamera: 'Đặt lại góc nhìn',
      toggleDimensions: 'Thước đo',
      toggleIssues: 'Kiểm tra',
      webglUnavailableTitle: 'Trình duyệt chưa hỗ trợ WebGL 3D',
      webglUnavailableHint: 'Hãy bật tăng tốc phần cứng hoặc mở trên trình duyệt hiện đại để xem phòng 3D.',
    },
    canvas: {
      zoomIn: 'Phóng to',
      zoomOut: 'Thu nhỏ',
      fitToScreen: 'Vừa khung nhìn',
      toggleGrid: 'Lưới',
      toggleClearance: 'Vùng mở',
      toggleMeasurements: 'Thước đo',
      toggleIssues: 'Cảnh báo',
      issuesCountAria: 'Xem danh sách cảnh báo không gian',
      emptyRoomTitle: 'Phòng đang trống',
      emptyRoomHint: 'Chọn một món đồ ở thư viện để đặt vào mặt bằng.',
      panHint: 'Giữ Space và kéo để di chuyển',
      snapOffHint: 'Tắt hít lưới',
      lockedLabel: 'Đã khóa',
    },
    mobile: {
      catalogTab: 'Thư viện',
      inspectorTab: 'Thuộc tính',
      menuTab: 'Tiện ích',
      toolsSection: 'Thao tác nhanh',
      preferencesSection: 'Hiển thị',
      closeSheet: 'Đóng bảng',
    },
    shortcuts: {
      title: 'Phím tắt nhanh',
      undo: 'Hoàn tác',
      redo: 'Làm lại',
      rotate: 'Xoay món đồ 90°',
      duplicate: 'Nhân bản món đồ',
      delete: 'Xóa món đồ đang chọn',
      nudge: 'Dịch chuyển theo bước lưới (5 / 10 / 25 cm)',
      nudgeFast: 'Dịch chuyển nhanh gấp đôi bước lưới',
      deselect: 'Bỏ chọn',
      fitToScreen: 'Căn vừa khung nhìn',
      pan: 'Di chuyển vùng nhìn',
      disableSnap: 'Tạm tắt hít lưới khi kéo',
      cameraDiorama: 'Góc nhìn Diorama',
      cameraEyeLevel: 'Góc nhìn tầm mắt',
      cameraTopDown: 'Góc nhìn từ trên',
      cycleMood: 'Đổi ánh sáng Sáng / Chiều / Đêm',
      cycleGridStep: 'Đổi bước lưới (5 / 10 / 25 cm)',
    },
    gridControls: {
      buttonAria: 'Cài đặt lưới di chuyển',
      popoverTitle: 'Lưới di chuyển',
      stepLabel: 'Bước di chuyển',
      fullRoomLabel: 'Hiện lưới toàn phòng',
      localOnlyHint: 'Mặc định chỉ hiện dưới vật khi kéo',
      shortcutHint: 'Phím G đổi nhanh cỡ lưới',
      stepToast: (step: number) => `Bước lưới: ${step}×${step} cm`,
    },
    surfaceControls: {
      layerLabel: 'Vị trí đặt',
      onSurface: 'Trên mặt bàn',
      onFloor: 'Dưới sàn / gầm',
      placedOn: (name: string, cm: number) => `Trên ${name} (${cm} cm)`,
      tuckedUnder: (name: string) => `Dưới gầm ${name}`,
      altToggleHint: 'Giữ Alt khi kéo để chuyển mặt bàn / dưới gầm',
      cannotSwitchLayer: 'Không đủ chỗ để chuyển tầng tại vị trí này.',
    },
    toasts: {
      linkCopied: 'Đã sao chép đường dẫn bản vẽ.',
      linkCopyFailed: 'Không thể sao chép đường dẫn. Hãy chép trực tiếp từ thanh địa chỉ.',
      hashLoaded: 'Đã mở bản vẽ từ đường dẫn chia sẻ.',
      hashInvalid: 'Đường dẫn chia sẻ không hợp lệ hoặc bị cắt ngắn. Đã mở bản vẽ mặc định.',
      templateLoaded: 'Đã tải mẫu mặt bằng mới.',
      variantAdded: 'Đã tạo phương án trống mới.',
      variantDuplicated: 'Đã nhân bản phương án hiện tại.',
      variantDeleted: 'Đã xóa phương án.',
      maxVariantsReached: 'Chỉ hỗ trợ tối đa 5 phương án trong một bản vẽ.',
      cannotDeleteLastVariant: 'Cần giữ lại ít nhất 1 phương án.',
      itemAdded: 'Đã thêm món đồ vào phòng.',
      itemDuplicated: 'Đã nhân bản món đồ.',
      itemDeleted: 'Đã xóa món đồ.',
      openingAdded: 'Đã thêm chi tiết lên tường.',
      openingDeleted: 'Đã xóa chi tiết tường.',
      pngDownloaded: 'Đã tải ảnh bản vẽ PNG.',
      pngCopied: 'Đã sao chép ảnh vào bộ nhớ tạm.',
      pngCopyFailed: 'Không thể sao chép ảnh. Hãy tải file PNG về máy.',
      pngExportFailed: 'Không tạo được ảnh PNG. Vui lòng thử lại.',
      markdownCopied: 'Đã sao chép bảng chi phí dạng Markdown.',
      csvCopied: 'Đã sao chép bảng chi phí dạng CSV.',
      copyFailed: 'Trình duyệt từ chối quyền sao chép.',
      storageQuotaWarning: 'Bộ nhớ trình duyệt đã đầy, chưa thể tự lưu bản vẽ.',
      styleUpdated: 'Đã đổi kiểu dáng nội thất.',
      itemSwapped: 'Đã đổi sang mẫu nội thất mới.',
      roomStyleUpdated: 'Đã cập nhật phong cách phòng.',
      customModelAdded: 'Đã tải và đặt mô hình 3D vào phòng.',
      snapshotDownloaded: 'Đã tải ảnh chụp 3D PNG.',
      snapshotCopied: 'Đã sao chép ảnh chụp 3D.',
    },
    confirmations: {
      deleteVariant: 'Xóa phương án này khỏi bản vẽ?',
      replaceWithTemplate: 'Thay bản vẽ hiện tại bằng mẫu này?',
    },
    tileGrid: {
      tileUnit: 'ô',
      cellSizeLabel: 'Mỗi ô = 25 × 25 cm',
      footprintLabel: 'Diện tích chiếm',
      floorGridLabel: 'Lưới sàn',
      dropBlockedOccupied: 'Vị trí ô đích bị trùng với đồ khác, đã trả về ô cũ',
      dropBlockedOutOfBounds: 'Món đồ vượt ra ngoài ô sàn phòng, đã trả về ô cũ',
      dropBlockedDoor: 'Vị trí ô đích chắn vòng cung mở cửa, đã trả về ô cũ',
      rotateBlocked: 'Không đủ ô trống để xoay 90° tại vị trí này',
      placeNoSpace: 'Không còn đủ ô trống trong phòng cho món đồ này',
      wallBlockedOpening: 'Vị trí trên tường bị vướng cửa hoặc cửa sổ.',
      wallNoSpace: 'Không còn khoảng tường trống cho món đồ này.',
      wallBadge: 'Treo tường',
      dragTileHint: 'Kéo đồ theo bước lưới đã chọn (5 / 10 / 25 cm) · Vùng xanh đặt được, vùng đỏ bị chắn',
      roomGridSummary: (cols: number, rows: number) => `${cols} × ${rows} ô`,
    },
  },

  en: {
    app: {
      brand: 'room.exe',
      pageTitle: 'room.exe | 3D anime room builder to scale',
      modeRoom: 'Room',
      modeDesk: 'Desk',
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      close: 'Close',
      delete: 'Delete',
      duplicate: 'Duplicate',
      add: 'Add',
      apply: 'Apply',
      reset: 'Reset',
      edit: 'Edit',
      copy: 'Copy',
      copied: 'Copied',
      search: 'Search',
      none: 'None',
      optional: 'Optional',
      confirm: 'Confirm',
      done: 'Done',
      items: 'items',
      variants: 'options',
    },
    topBar: {
      projectNameLabel: 'Project name',
      projectNamePlaceholder: 'Name your floor plan...',
      templates: 'Templates',
      roomConfig: 'Room size',
      variantsLabel: 'Layout options',
      addVariant: 'Add blank option',
      duplicateVariant: 'Duplicate option',
      renameVariant: 'Rename option',
      deleteVariant: 'Delete option',
      maxVariantsHint: 'Up to 5 options',
      undo: 'Undo',
      redo: 'Redo',
      unitLabel: 'Units',
      unitMetric: 'cm',
      unitImperial: 'in',
      currencyLabel: 'Currency',
      currencyVnd: 'VND',
      currencyUsd: 'USD',
      languageLabel: 'Language',
      themeToggle: 'Toggle light and dark theme',
      themeLight: 'Light',
      themeDark: 'Dark',
      budget: 'Budget',
      share: 'Share',
      exportPng: 'Export PNG',
      snapshot3d: '3D snapshot',
      shortcuts: 'Shortcuts',
    },
    catalog: {
      title: 'Furniture',
      furnitureTab: 'Furniture',
      finishesTab: 'Room',
      upload3dTab: '3D (.glb)',
      collapseDrawer: 'Collapse catalog',
      expandDrawer: 'Open catalog',
      openDock: 'Open build tray',
      closeDock: 'Hide build tray',
      scrollLeft: 'Scroll left',
      scrollRight: 'Scroll right',
      quickAddCustom: 'Create custom block',
      searchPlaceholder: 'Search desk, monitor, lamp, plant...',
      allCategories: 'All',
      noResults: 'No matching furniture found.',
      clearSearch: 'Clear search',
      clickToAddHint: 'Click to place on floor plan',
      openingsSection: 'Doors & outlets',
      addDoor: 'Door',
      addWindow: 'Window',
      addOutlet: 'Power outlet',
      customItemSection: 'Custom item',
      customNameLabel: 'Item name',
      customNamePlaceholder: 'e.g. Corner shelf, air purifier',
      customWidthLabel: 'Width',
      customDepthLabel: 'Depth',
      customHeightLabel: 'Height',
      customColorLabel: 'Fill color',
      addCustomItem: 'Add to room',
      defaultCustomLabel: 'Custom item',
    },
    finishes: {
      roomStyleSection: 'Room finishes',
      floorFinishLabel: 'Floor finish',
      wallFinishLabel: 'Wall finish',
      openingsLabel: 'Openings',
    },
    customModel: {
      title: 'Upload 3D model (.glb)',
      uploadButton: 'Choose 3D file',
      dropzoneHint: 'Drop a .glb or .gltf file here, or click to browse',
      supportedFormats: 'Supports .glb, .gltf <= 25 MB',
      modelNameLabel: 'Model name',
      modelNamePlaceholder: 'e.g. Floor lamp, camera shelf',
      widthLabel: 'Width',
      depthLabel: 'Depth',
      heightLabel: 'Height',
      placeInRoom: 'Place in room',
      uploading: 'Loading 3D model...',
      replaceFile: 'Choose another file',
      libraryTitle: 'Uploaded models in this session',
      emptyLibrary: 'No custom 3D models uploaded yet.',
      errorWrongFileType: 'Unsupported file type. Please choose a .glb or .gltf file.',
      errorFileTooLarge: 'File exceeds 25 MB. Please choose a smaller model.',
      errorLoadFailed: 'Could not load this 3D model. The file may be corrupted or missing embedded assets.',
      localOnlyNotice: 'Uploaded 3D models stay local to this browser and are not embedded in shared links.',
      missingLocalModel: 'Local 3D model not found on this device',
    },
    quickSwap: {
      title: 'Quick swap',
      styleVariantLabel: 'Change style',
      sameCategoryLabel: 'Swap similar item',
      colorLabel: 'Color',
      detailsAndSize: 'Details & size',
      heightLabel: 'Height',
      deselect: 'Deselect',
      rotate90: 'Rotate 90°',
      duplicate: 'Duplicate',
      delete: 'Delete',
      lock: 'Lock',
      unlock: 'Unlock',
      wallMountLabel: 'Mounted wall',
      mountHeightLabel: 'Height from floor',
      mountPresetLow: 'Low',
      mountPresetEye: 'Eye level',
      mountPresetHigh: 'High',
    },
    inspector: {
      title: 'Inspector',
      roomOverview: 'Room overview',
      editRoom: 'Edit room',
      shapeLabel: 'Room shape',
      shapeRect: 'Rectangle',
      shapeLShape: 'L-shape',
      dimensionsLabel: 'Dimensions',
      floorAreaLabel: 'Floor area',
      furnitureAreaLabel: 'Furniture footprint',
      occupancyLabel: 'Coverage',
      itemCountLabel: 'Furniture count',
      openingCountLabel: 'Doors & outlets',
      selectedItem: 'Selected item',
      selectedOpening: 'Selected opening',
      nameLabel: 'Label',
      widthLabel: 'Width',
      depthLabel: 'Depth',
      heightLabel: 'Height',
      styleVariantLabel: 'Design style',
      rotationLabel: 'Rotation',
      rotate90: 'Rotate 90°',
      positionLabel: 'Position',
      xLabel: 'X',
      yLabel: 'Y',
      clearanceSection: 'Clearance zone',
      clearanceFront: 'Front',
      clearanceBack: 'Back',
      clearanceLeft: 'Left',
      clearanceRight: 'Right',
      colorLabel: 'Color',
      budgetSection: 'Budget & shopping link',
      priceLabel: 'Estimated price',
      pricePlaceholder: '0',
      linkLabel: 'Product URL',
      linkPlaceholder: 'https://...',
      invalidLinkError: 'Only http:// and https:// URLs are allowed.',
      openLink: 'Open product page',
      noteLabel: 'Note',
      notePlaceholder: 'Finish, store name, delivery note...',
      lockPosition: 'Lock position',
      unlockPosition: 'Unlock position',
      nonBlockingLabel: 'Place under furniture (rug)',
      duplicateItem: 'Duplicate',
      deleteItem: 'Delete item',
      openingKindLabel: 'Type',
      openingWallLabel: 'Wall',
      openingOffsetLabel: 'Offset along wall',
      openingWidthLabel: 'Width',
      openingSwingLabel: 'Door swing',
      deleteOpening: 'Delete opening',
      wallNames: {
        top: 'Top wall',
        right: 'Right wall',
        bottom: 'Bottom wall',
        left: 'Left wall',
        'inner-h': 'Inner horizontal wall',
        'inner-v': 'Inner vertical wall',
      },
      swingNames: {
        'in-left': 'Inward, left hinge',
        'in-right': 'Inward, right hinge',
        'out-left': 'Outward, left hinge',
        'out-right': 'Outward, right hinge',
      },
      openingKindNames: {
        door: 'Door',
        window: 'Window',
        outlet: 'Power outlet',
      },
      issuesSection: 'Spatial checks',
      noIssues: 'Layout looks clear with no overlaps or tight walkways.',
      errorsLabel: 'errors',
      warningsLabel: 'warnings',
    },
    issues: {
      severity: {
        error: 'Error',
        warning: 'Warning',
      },
      codes: {
        OUT_OF_BOUNDS: {
          title: 'Outside room walls',
          description: 'This item extends past the interior boundary of the room.',
        },
        ITEM_OVERLAP: {
          title: 'Overlapping furniture',
          description: 'Two furniture pieces occupy the same floor space.',
        },
        DOOR_SWING_BLOCKED: {
          title: 'Door swing blocked',
          description: 'An item sits inside the door swing arc and obstructs opening.',
        },
        CLEARANCE_BLOCKED: {
          title: 'Clearance zone obstructed',
          description: 'Door opening or chair pull-out space is blocked by a wall or another item.',
        },
        NARROW_WALKWAY: {
          title: 'Walkway narrower than 60 cm',
          description: 'This gap is too tight for comfortable walking. Leave at least 60 cm or push flush.',
        },
      },
      measuredGapPrefix: 'Measured',
      recommendedWalkway: 'Recommended 60 cm or wider',
    },
    roomConfig: {
      title: 'Room dimensions',
      subtitle: 'Enter interior wall measurements. Every item stays true to scale.',
      shapeLabel: 'Room shape',
      rectOption: 'Rectangle',
      lShapeOption: 'L-shape',
      widthLabel: 'Total width',
      heightLabel: 'Total length',
      cutCornerLabel: 'Cutout corner (bath / column)',
      cutWidthLabel: 'Cutout width',
      cutHeightLabel: 'Cutout length',
      cornerNames: {
        tl: 'Top left',
        tr: 'Top right',
        bl: 'Bottom left',
        br: 'Bottom right',
      },
      previewAreaLabel: 'Estimated floor area',
      validationMinSize: 'Room dimensions must be between 150 cm and 1200 cm.',
      validationCutTooLarge: 'Cutout must be at least 50 cm and leave at least 75 cm along each remaining wall.',
      applyButton: 'Update room',
    },
    budget: {
      title: 'Budget summary',
      subtitle: 'Itemized furniture list for the active layout option.',
      currencyLabel: 'Currency',
      currencyNote: 'Changes display formatting only without converting exchange rates.',
      colItem: 'Item',
      colSize: 'Size',
      colQty: 'Qty',
      colUnitPrice: 'Unit price',
      colSubtotal: 'Subtotal',
      colLink: 'Link',
      totalLabel: 'Estimated total',
      pricedSummary: 'Priced',
      emptyTitle: 'No furniture in this layout yet',
      emptyDescription: 'Place furniture on the plan and add prices in the Inspector to calculate your total.',
      copyMarkdown: 'Copy Markdown',
      copyCsv: 'Copy CSV',
      visitLink: 'Open link',
      unpriced: 'Unpriced',
    },
    templates: {
      title: 'Room templates',
      subtitle: 'Start with a furnished sample layout or begin from an empty room.',
      useTemplate: 'Use template',
      replaceNotice: 'Loading a template replaces the current plan. You can still Undo anytime.',
    },
    exportModal: {
      title: 'Export PNG floor plan',
      subtitle: 'Render a crisp high-resolution image with dimensions for sharing or printing.',
      title3d: '3D snapshot',
      subtitle3d: 'Save the current 3D view as a crisp image to share or keep.',
      postcardFrame: 'Postcard frame',
      showRoomInfo: 'Show room info',
      captureButton: 'Take 3D snapshot',
      previewAlt3d: '3D room snapshot preview',
      scaleLabel: 'Resolution',
      scale2x: '2x (Messaging & web)',
      scale3x: '3x (Print & zoom)',
      themeLabel: 'Canvas theme',
      themeLight: 'Light',
      themeDark: 'Dark',
      includeGrid: 'Show measurement grid',
      includeClearance: 'Show door arcs and clearance zones',
      includeDimensions: 'Show wall and item dimensions',
      includeLegend: 'Include title bar and room summary',
      downloadPng: 'Download PNG',
      copyImage: 'Copy image',
      exporting: 'Rendering image...',
      previewAlt: 'PNG floor plan preview',
      copyNotSupported: 'Clipboard image copy is not supported in this browser. Download the PNG instead.',
    },
    scene3d: {
      loadingTitle: 'Building 3D room...',
      loadingHint: 'Preparing lighting, furniture, and room scale',
      dragHint: 'Drag floor or hold Space to orbit 360° · Q/E orbit 90° · G cycle grid (5/10/25 cm)',
      dragHintMobile: 'Tap items to select & drag · Drag background to orbit 360°',
      tools: {
        arrange: 'Move',
        orbit: 'Orbit',
      },
      orbitLeft90: 'Orbit room left 90°',
      orbitRight90: 'Orbit room right 90°',
      lightingMoodLabel: 'Lighting',
      lightingMoods: {
        morning: 'Morning',
        afternoon: 'Sunset',
        night: 'Night',
      },
      cameraLabel: 'Camera',
      cameraPresets: {
        diorama: 'Diorama',
        'eye-level': 'Eye level',
        'top-down': 'Top down',
      },
      resetCamera: 'Reset camera',
      toggleDimensions: 'Dimensions',
      toggleIssues: 'Checks',
      webglUnavailableTitle: 'WebGL 3D is unavailable',
      webglUnavailableHint: 'Enable hardware acceleration or open in a modern browser to view the 3D room.',
    },
    canvas: {
      zoomIn: 'Zoom in',
      zoomOut: 'Zoom out',
      fitToScreen: 'Fit to screen',
      toggleGrid: 'Grid',
      toggleClearance: 'Clearance',
      toggleMeasurements: 'Dimensions',
      toggleIssues: 'Checks',
      issuesCountAria: 'Inspect spatial layout warnings',
      emptyRoomTitle: 'This room is empty',
      emptyRoomHint: 'Pick an item from the catalog to place it on the plan.',
      panHint: 'Hold Space and drag to pan',
      snapOffHint: 'Snap off',
      lockedLabel: 'Locked',
    },
    mobile: {
      catalogTab: 'Catalog',
      inspectorTab: 'Inspector',
      menuTab: 'Menu',
      toolsSection: 'Workspace tools',
      preferencesSection: 'Preferences',
      closeSheet: 'Close panel',
    },
    shortcuts: {
      title: 'Keyboard shortcuts',
      undo: 'Undo',
      redo: 'Redo',
      rotate: 'Rotate item 90°',
      duplicate: 'Duplicate item',
      delete: 'Delete selected item',
      nudge: 'Move by active grid step (5 / 10 / 25 cm)',
      nudgeFast: 'Move by double the active grid step',
      deselect: 'Clear selection',
      fitToScreen: 'Fit plan to screen',
      pan: 'Pan canvas',
      disableSnap: 'Temporarily disable snap',
      cameraDiorama: 'Diorama camera',
      cameraEyeLevel: 'Eye-level camera',
      cameraTopDown: 'Top-down camera',
      cycleMood: 'Cycle Morning / Sunset / Night',
      cycleGridStep: 'Cycle grid step (5 / 10 / 25 cm)',
    },
    gridControls: {
      buttonAria: 'Movement grid settings',
      popoverTitle: 'Movement grid',
      stepLabel: 'Snap step',
      fullRoomLabel: 'Show full-room grid',
      localOnlyHint: 'Hidden at rest; shown under dragged items',
      shortcutHint: 'Press G to cycle grid size',
      stepToast: (step: number) => `Grid step: ${step}×${step} cm`,
    },
    surfaceControls: {
      layerLabel: 'Placement layer',
      onSurface: 'On surface',
      onFloor: 'Floor / under',
      placedOn: (name: string, cm: number) => `On ${name} (${cm} cm)`,
      tuckedUnder: (name: string) => `Under ${name}`,
      altToggleHint: 'Hold Alt while dragging to toggle surface / floor',
      cannotSwitchLayer: 'Not enough space to switch layers here.',
    },
    toasts: {
      linkCopied: 'Shareable layout link copied.',
      linkCopyFailed: 'Could not copy link. Copy it directly from the address bar.',
      hashLoaded: 'Loaded shared floor plan from link.',
      hashInvalid: 'Shared link is invalid or truncated. Loaded the default layout instead.',
      templateLoaded: 'Template loaded.',
      variantAdded: 'Added a new blank option.',
      variantDuplicated: 'Duplicated the active option.',
      variantDeleted: 'Option deleted.',
      maxVariantsReached: 'You can compare up to 5 options per project.',
      cannotDeleteLastVariant: 'At least 1 layout option must remain.',
      itemAdded: 'Item added to room.',
      itemDuplicated: 'Item duplicated.',
      itemDeleted: 'Item removed.',
      openingAdded: 'Wall opening added.',
      openingDeleted: 'Wall opening removed.',
      pngDownloaded: 'PNG floor plan downloaded.',
      pngCopied: 'Floor plan image copied to clipboard.',
      pngCopyFailed: 'Could not copy image. Download the PNG file instead.',
      pngExportFailed: 'Could not export PNG. Please try again.',
      markdownCopied: 'Budget table copied as Markdown.',
      csvCopied: 'Budget table copied as CSV.',
      copyFailed: 'Clipboard access was denied by the browser.',
      storageQuotaWarning: 'Browser storage is full. Changes could not be auto-saved.',
      styleUpdated: 'Furniture style updated.',
      itemSwapped: 'Swapped to new furniture model.',
      roomStyleUpdated: 'Room finish updated.',
      customModelAdded: '3D model loaded and placed in room.',
      snapshotDownloaded: '3D snapshot downloaded.',
      snapshotCopied: '3D snapshot copied to clipboard.',
    },
    confirmations: {
      deleteVariant: 'Remove this layout option from the project?',
      replaceWithTemplate: 'Replace the current floor plan with this template?',
    },
    tileGrid: {
      tileUnit: 'tiles',
      cellSizeLabel: '1 tile = 25 × 25 cm',
      footprintLabel: 'Footprint',
      floorGridLabel: 'Floor grid',
      dropBlockedOccupied: 'Target tiles overlap another item, returned to previous tiles',
      dropBlockedOutOfBounds: 'Item extends outside room tiles, returned to previous tiles',
      dropBlockedDoor: 'Target tiles block a door swing, returned to previous tiles',
      rotateBlocked: 'Not enough free tiles to rotate 90° here',
      placeNoSpace: 'Not enough free tiles left in the room for this item',
      wallBlockedOpening: 'Wall spot is blocked by a door or window.',
      wallNoSpace: 'No free wall space available for this item.',
      wallBadge: 'Wall-mounted',
      dragTileHint: 'Drag items on the active grid step (5 / 10 / 25 cm) · Green fits, red is blocked',
      roomGridSummary: (cols: number, rows: number) => `${cols} × ${rows} tiles`,
    },
  },
};

export function getTranslations(locale: Locale): Translations {
  return TRANSLATIONS[locale];
}

export const t = getTranslations;
