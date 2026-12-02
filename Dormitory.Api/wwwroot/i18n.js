(() => {
  const dictionaries = {
    tr: {
      brand: { title: "Yurt Yönetim Sistemi" },
      account: {
        menu: "Profil menüsünü aç",
        profile: "Profilim",
        settings: "Hesap Ayarları",
        logout: "Çıkış Yap",
        profileTitle: "Profilim",
        profileDescription: "Hesap bilgilerinizi ve erişim kapsamınızı görüntüleyin.",
        username: "Kullanıcı adı",
        email: "E-posta",
        noEmail: "Hesaba bağlı e-posta yok",
        roles: "Roller",
        permissions: "İzinler",
        createdAt: "Hesap oluşturulma tarihi",
        passwordTitle: "Hesap ayarları",
        passwordDescription: "Hesap güvenliğiniz için mevcut parolanızı doğrulayın.",
        currentPassword: "Mevcut parola",
        newPassword: "Yeni parola",
        repeatPassword: "Yeni parola (tekrar)",
        passwordHint: "Parolanız en az 12 karakter olmalıdır.",
        passwordMismatch: "Yeni parola alanları eşleşmiyor.",
        passwordUpdated: "Parolanız güncellendi.",
        savePassword: "Parolayı güncelle"
      },
      roles: {
        Admin: "Yönetici",
        "Dormitory Manager": "Yurt Müdürü",
        "Accounting Staff": "Muhasebe Personeli"
      },
      statuses: {
        Active: "Aktif", Inactive: "Pasif", Suspended: "Askıda", Departed: "Ayrıldı",
        Open: "Açık", Cancelled: "İptal", Recorded: "Kaydedildi", Voided: "İptal edildi",
        Pending: "Bekliyor", Approved: "Onaylandı", Rejected: "Reddedildi",
        Entry: "Giriş", Exit: "Çıkış"
      },
      paymentMethods: {
        "Bank Transfer": "Banka havalesi", Cash: "Nakit", Card: "Kart", Online: "Çevrim içi"
      },
      datePicker: {
        previousMonth: "Önceki ay",
        nextMonth: "Sonraki ay",
        openCalendar: "Takvimi aç",
        calendarFor: "Takvim:",
        today: "Bugün",
        required: "Bu alan zorunludur.",
        invalidDate: "GG.AA.YYYY biçiminde geçerli bir tarih girin.",
        invalidDateTime: "GG.AA.YYYY SS:dd biçiminde geçerli bir tarih ve saat girin.",
        invalidNumber: "Geçerli bir sayı girin."
      },
      validation: {
        required: "Bu alan zorunludur.",
        email: "Geçerli bir e-posta adresi girin.",
        minLength: "En az {count} karakter girin.",
        maxLength: "En fazla {count} karakter girin.",
        minimum: "Değer en az {value} olmalıdır.",
        maximum: "Değer en fazla {value} olmalıdır.",
        step: "Değer {step} adımlarıyla girilmelidir."
      },
      auditOperations: { Insert: "Kayıt oluşturuldu", Update: "Kayıt güncellendi", Delete: "Kayıt silindi" },
      auditTables: {
        Students: "Öğrenciler", Buildings: "Binalar", Rooms: "Odalar", Beds: "Yataklar",
        RoomAssignments: "Yatak atamaları", Payments: "Ödemeler", FeeCharges: "Ücretler",
        PaymentAllocations: "Ödeme tahsisleri", EntryExitLogs: "Giriş ve çıkış kayıtları",
        Departures: "Ayrılışlar", LeaveRequests: "İzin talepleri", Staff: "Personel",
        Users: "Kullanıcı hesapları", UserRoles: "Kullanıcı rolleri", AppRoles: "Roller"
      },
      permissions: {
        "dashboard.view": "Gösterge panelini görüntüleme",
        "students.view": "Öğrenci kayıtlarını görüntüleme",
        "students.manage": "Öğrenci ekleme ve düzenleme",
        "rooms.view": "Bina, oda ve yatakları görüntüleme",
        "rooms.manage": "Bina, oda ve yatakları yönetme",
        "assignments.manage": "Yatak atamalarını yönetme",
        "departures.manage": "Öğrenci ayrılışlarını yönetme",
        "operations.manage": "İzin ve giriş/çıkış işlemlerini yönetme",
        "staff.manage": "Personel kayıtlarını yönetme",
        "finance.manage": "Ücret ve ödeme kayıtlarını yönetme",
        "reports.view": "Raporları görüntüleme",
        "users.manage": "Kullanıcı ve rol yetkilerini yönetme",
        "audit.view": "İşlem geçmişini görüntüleme",
        "account.manage": "Hesap ayarlarını yönetme"
      },
      dashboard: {
        title: "Genel Bakış",
        description: "Yurt operasyonlarının güncel ve gerçek zamanlı özeti.",
        emptyTitle: "Yurt yönetimine başlayın",
        emptyDescription: "Henüz öğrenci, oda veya yatak kaydı yok. İlk kayıtları ekleyerek doluluk ve finans özetini oluşturmaya başlayın.",
        addBuilding: "İlk binayı ekle",
        addStudent: "İlk öğrenciyi ekle",
        students: "Öğrenciler",
        activeStudents: "Aktif",
        inactiveStudents: "Aktif olmayan",
        rooms: "Odalar",
        activeRooms: "Etkin oda",
        beds: "Yataklar",
        occupiedBeds: "Dolu",
        emptyBeds: "Boş",
        occupancy: "Doluluk oranı",
        collected: "Toplam tahsilat",
        outstanding: "Ödenmemiş bakiye",
        overdue: "Vadesi geçmiş",
        recentStudents: "Son öğrenci kayıtları",
        recentMovements: "Son giriş ve çıkışlar",
        recentOperations: "Son sistem işlemleri",
        studentNumber: "Öğrenci numarası",
        registrationDate: "Kayıt tarihi",
        operation: "İşlem",
        record: "Kayıt",
        time: "Tarih ve saat",
        noStudents: "Henüz öğrenci kaydı yok.",
        noMovements: "Henüz giriş veya çıkış kaydı yok.",
        noOperations: "Henüz sistem işlemi kaydedilmemiş.",
        noBeds: "Doluluk oranı hesaplamak için etkin yatak ekleyin.",
        financeRestricted: "Finans özeti yalnızca yetkili kullanıcılar tarafından görüntülenebilir."
      },
      students: {
        details: "Detayları görüntüle",
        sort: "Sıralama",
        sortNameAsc: "Ada göre (A–Z)",
        sortNameDesc: "Ada göre (Z–A)",
        sortNumber: "Öğrenci numarasına göre",
        sortAdmission: "Kayıt tarihine göre",
        previous: "Önceki sayfa",
        next: "Sonraki sayfa",
        page: "Sayfa",
        of: "/",
        noMatches: "Aramanızla eşleşen öğrenci bulunamadı.",
        addFirst: "İlk öğrenci kaydını oluşturun.",
        studentDetails: "Öğrenci detayları",
        roomHistory: "Oda ve yatak geçmişi",
        charges: "Ücret kaydı",
        payments: "Ödeme kaydı",
        noAssignments: "Oda veya yatak ataması bulunmuyor."
      },
      common: {
        loading: "Bilgiler yükleniyor",
        retry: "Yeniden dene",
        close: "Kapat",
        cancel: "Vazgeç",
        save: "Kaydet",
        noRecords: "Gösterilecek kayıt yok.",
        details: "Detaylar",
        yes: "Evet",
        no: "Hayır"
      }
    },
    en: {
      copy: {},
      datePicker: {
        previousMonth: "Previous month",
        nextMonth: "Next month",
        openCalendar: "Open calendar",
        calendarFor: "Calendar for",
        today: "Today",
        required: "This field is required.",
        invalidDate: "Enter a valid date in DD.MM.YYYY format.",
        invalidDateTime: "Enter a valid date and time in DD.MM.YYYY HH:mm format.",
        invalidNumber: "Enter a valid number."
      },
      validation: {
        required: "This field is required.",
        email: "Enter a valid email address.",
        minLength: "Enter at least {count} characters.",
        maxLength: "Enter no more than {count} characters.",
        minimum: "The value must be at least {value}.",
        maximum: "The value must be no greater than {value}.",
        step: "Enter a value in increments of {step}."
      }
    },
    ar: {
      copy: {},
      datePicker: {
        previousMonth: "الشهر السابق",
        nextMonth: "الشهر التالي",
        openCalendar: "فتح التقويم",
        calendarFor: "تقويم",
        today: "اليوم",
        required: "هذا الحقل مطلوب.",
        invalidDate: "أدخل تاريخاً صالحاً بصيغة يوم/شهر/سنة.",
        invalidDateTime: "أدخل تاريخاً ووقتاً صالحين.",
        invalidNumber: "أدخل رقماً صالحاً."
      },
      validation: {
        required: "هذا الحقل مطلوب.",
        email: "أدخل عنوان بريد إلكتروني صالحاً.",
        minLength: "أدخل {count} أحرف على الأقل.",
        maxLength: "أدخل {count} أحرف كحد أقصى.",
        minimum: "يجب ألا تقل القيمة عن {value}.",
        maximum: "يجب ألا تزيد القيمة عن {value}.",
        step: "أدخل قيمة بزيادات قدرها {step}."
      }
    }
  };

  const locale = "tr";
  const dateSettingsByLocale = {
    tr: {
      baseTag: "tr-TR", numberingSystem: "latn", dateOrder: ["day", "month", "year"],
      dateSeparator: ".", datePlaceholder: "GG.AA.YYYY", dateTimePlaceholder: "GG.AA.YYYY SS:dd",
      firstDay: 1, decimalSeparator: ",", groupSeparator: "."
    },
    en: {
      baseTag: "en-GB", numberingSystem: "latn", dateOrder: ["day", "month", "year"],
      dateSeparator: ".", datePlaceholder: "DD.MM.YYYY", dateTimePlaceholder: "DD.MM.YYYY HH:mm",
      firstDay: 1, decimalSeparator: ".", groupSeparator: ","
    },
    ar: {
      baseTag: "ar-EG", numberingSystem: "arab", dateOrder: ["day", "month", "year"],
      dateSeparator: "/", datePlaceholder: "يوم/شهر/سنة", dateTimePlaceholder: "يوم/شهر/سنة، ساعة:دقيقة",
      firstDay: 6, decimalSeparator: "٫", groupSeparator: "٬"
    }
  };
  const dateSettings = Object.freeze(dateSettingsByLocale[locale] || dateSettingsByLocale.tr);
  const localeTag = dateSettings.baseTag + "-u-ca-gregory-nu-" + dateSettings.numberingSystem;

  function t(key) {
    const value = key.split(".").reduce((current, part) => current?.[part], dictionaries[locale]);
    if (typeof value === "string") return value;
    const fallback = key.split(".").reduce((current, part) => current?.[part], dictionaries.tr);
    return typeof fallback === "string" ? fallback : key;
  }

  function translateNode(node) {
    if (locale === "tr") return;
    if (node.nodeType === Node.TEXT_NODE) {
      const original = node.nodeValue || "";
      const source = original.trim();
      const translation = dictionaries[locale]?.copy?.[source];
      if (source && typeof translation === "string") node.nodeValue = original.replace(source, translation);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    for (const attribute of ["placeholder", "title", "aria-label", "alt"]) {
      const source = node.getAttribute(attribute);
      const translation = source && dictionaries[locale]?.copy?.[source];
      if (typeof translation === "string") node.setAttribute(attribute, translation);
    }
    node.childNodes.forEach(translateNode);
  }

  function observe(root) {
    if (locale === "tr" || !root || !window.MutationObserver) return null;
    translateNode(root);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "childList") record.addedNodes.forEach(translateNode);
        else if (record.type === "attributes") translateNode(record.target);
      }
    });
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label", "alt"] });
    return observer;
  }

  window.YurtI18n = Object.freeze({
    locale,
    localeTag,
    dateSettings,
    supportedLocales: Object.freeze(["tr"]),
    t,
    observe,
    dictionaries
  });
})();
