const copy: Record<string, [string, string]> = {
    find: ['Find Family', 'കുടുംബാംഗങ്ങളെ കണ്ടെത്തുക'],
    join: ['Join the Family', 'കുടുംബത്തിൽ ചേരുക'],
    events: ['Events', 'പരിപാടികൾ'],
    tree: ['Family Tree', 'കുടുംബവൃക്ഷം'],
    profile: ['My Profile', 'എന്റെ പ്രൊഫൈൽ'],
    home: ['Home', 'പ്രധാന പേജ്'],
    about: ['About', 'ഞങ്ങളെക്കുറിച്ച്'],
    gallery: ['Gallery', 'ചിത്രശാല'],
    announcements: ['Announcements', 'അറിയിപ്പുകൾ'],
    donations: ['Donations', 'സംഭാവനകൾ'],
    contact: ['Contact', 'ബന്ധപ്പെടുക'],
    members: ['Members Area', 'അംഗങ്ങളുടെ ഭാഗം'],
    signIn: ['Sign In', 'സൈൻ ഇൻ ചെയ്യുക'],
    signOut: ['Sign Out', 'സൈൻ ഔട്ട് ചെയ്യുക'],
    customBranch: ['Other (type a branch)', 'മറ്റൊരു ശാഖ എഴുതുക'],
    typeBranch: ['Enter your family branch', 'നിങ്ങളുടെ കുടുംബ ശാഖ നൽകുക'],
    homeMap: ['Home Google Maps link (optional)', 'വീടിന്റെ Google Maps ലിങ്ക് (ഐച്ഛികം)'],
    homeMapHelp: ['Paste a Google Maps share link. Your address-sharing setting also controls who can see this link.', 'Google Maps പങ്കിടൽ ലിങ്ക് നൽകുക. വിലാസം പങ്കിടുന്നതിനുള്ള ക്രമീകരണം ഈ ലിങ്കിനും ബാധകമാണ്.'],
    homeMapInvalid: ['Enter a valid HTTPS Google Maps share link.', 'സാധുവായ HTTPS Google Maps ലിങ്ക് നൽകുക.'],
    homeMapLabel: ['Home map', 'വീടിന്റെ മാപ്പ്'],
    openHomeMap: ['View home on Google Maps', 'വീട് Google Maps-ൽ കാണുക'],
    cropTitle: ['Crop profile photo', 'പ്രൊഫൈൽ ചിത്രം ക്രോപ്പ് ചെയ്യുക'],
    cropHelp: ['Adjust the zoom and position to fit the square preview.', 'സമചതുര പ്രിവ്യൂവിൽ ചിത്രം ഒതുക്കാൻ സൂമും സ്ഥാനവും ക്രമീകരിക്കുക.'],
    cropZoom: ['Zoom', 'സൂം'],
    cropHorizontal: ['Horizontal position', 'ഇടത്-വലത് സ്ഥാനം'],
    cropVertical: ['Vertical position', 'മുകളിൽ-താഴെ സ്ഥാനം'],
    cropCancel: ['Cancel', 'റദ്ദാക്കുക'],
    cropUse: ['Use cropped photo', 'ക്രോപ്പ് ചെയ്ത ചിത്രം ഉപയോഗിക്കുക'],
    signupSucceeded: ['You signed up successfully!', 'രജിസ്ട്രേഷൻ വിജയിച്ചു!'],
    signupPending: ['The family committee will review your membership request.', 'കുടുംബ സമിതി നിങ്ങളുടെ അംഗത്വ അപേക്ഷ പരിശോധിക്കും.'],
    dismissNotice: ['Dismiss notification', 'അറിയിപ്പ് അടയ്ക്കുക'],
    treeYou: ['You', 'നിങ്ങൾ'],
    profileSaved: ['Profile saved.', 'പ്രൊഫൈൽ സൂക്ഷിച്ചു.'],
    search: ['Search', 'തിരയുക'],
    branch: ['Family branch', 'കുടുംബശാഖ'],
    allBranches: ['All Branches', 'എല്ലാ ശാഖകളും'],
    next: ['Next', 'അടുത്തത്'],
    previous: ['Previous', 'മുമ്പത്തേത്'],
    homeIntro: ['Find relatives, explore your family branch, and stay in touch between reunions.', 'ബന്ധുക്കളെ കണ്ടെത്തുക, കുടുംബശാഖ അറിയുക, സംഗമങ്ങൾക്കിടയിലും ബന്ധം തുടരുക.'],
    directoryIntro: ['Search by name, location, or profession.', 'പേര്, സ്ഥലം, തൊഴിൽ എന്നിവ ഉപയോഗിച്ച് തിരയുക.'],
    directorySecure: ['Secure Members Area', 'അംഗങ്ങളുടെ സുരക്ഷിത വിഭാഗം'],
    directoryFamily: ['Family', 'കുടുംബ'],
    directoryTitleWord: ['Directory', 'ഡയറക്ടറി'],
    directoryHero: ['Connecting Generations Through Heritage and Relationships', 'പാരമ്പര്യത്തിലൂടെയും ബന്ധങ്ങളിലൂടെയും തലമുറകളെ ചേർത്തുനിർത്തുന്നു'],
    directoryTotal: ['Total Members', 'ആകെ അംഗങ്ങൾ'],
    directoryBranches: ['Family Branches', 'കുടുംബശാഖകൾ'],
    directoryHometowns: ['Hometowns', 'സ്വദേശങ്ങൾ'],
    directoryGenerations: ['Generations', 'തലമുറകൾ'],
    directoryRetry: ['Try again', 'വീണ്ടും ശ്രമിക്കുക'],
    directoryApprovalRequired: ['Your membership must be approved to open the directory.', 'ഡയറക്ടറി തുറക്കാൻ അംഗത്വം അംഗീകരിക്കണം.'],
    directoryNeedsProfile: ['Complete your membership profile to browse the family directory.', 'കുടുംബ ഡയറക്ടറി കാണാൻ നിങ്ങളുടെ അംഗത്വ പ്രൊഫൈൽ പൂർത്തിയാക്കുക.'],
    directoryProfileUnavailable: ['Directory access is unavailable for this membership. Contact the family committee for help.', 'ഈ അംഗത്വത്തിന് ഡയറക്ടറി ലഭ്യമല്ല. സഹായത്തിന് കുടുംബ സമിതിയുമായി ബന്ധപ്പെടുക.'],
    directoryNoMembers: ['No member profiles are available yet.', 'അംഗങ്ങളുടെ പ്രൊഫൈലുകൾ ഇതുവരെ ലഭ്യമല്ല.'],
    directoryFooterAbout: ['Preserving our heritage and bringing family members together across generations.', 'പാരമ്പര്യം സംരക്ഷിക്കുകയും എല്ലാ തലമുറകളിലെയും കുടുംബാംഗങ്ങളെ ഒരുമിപ്പിക്കുകയും ചെയ്യുന്നു.'],
    directoryMotto: ['Family Motto', 'കുടുംബ ആപ്തവാക്യം'],
    directoryMottoText: ['United we stand, preserving our past, building our future.', 'ഒരുമിച്ചുനിൽക്കാം, ഭൂതകാലം കാത്തുസൂക്ഷിക്കാം, ഭാവി കെട്ടിപ്പടുക്കാം.'],
    directorySecureFooter: ['Secure Directory', 'സുരക്ഷിത ഡയറക്ടറി'],
    directoryPlaceholder: ['Search by name, location, profession…', 'പേര്, സ്ഥലം, തൊഴിൽ എന്നിവ ഉപയോഗിച്ച് തിരയുക…'],
    directoryGrid: ['Directory Grid', 'അംഗങ്ങളുടെ പട്ടിക'],
    directoryApply: ['Apply', 'പ്രയോഗിക്കുക'],
    directoryViewProfile: ['View Profile', 'പ്രൊഫൈൽ കാണുക'],
    directoryOccupation: ['Occupation', 'തൊഴിൽ'],
    directoryCountry: ['Country', 'രാജ്യം'],
    directoryGenerationUnknown: ['Generation unknown', 'തലമുറ ലഭ്യമല്ല'],
    directoryUnavailable: ['N/A', 'ലഭ്യമല്ല'],
    directoryShowing: ['Showing {visible} Members', '{visible} അംഗങ്ങൾ'],
    directoryShowingOne: ['Showing 1 Member', '1 അംഗം'],
    directoryShowingOf: ['Showing {visible} of {total} Members', '{total} പേരിൽ {visible} അംഗങ്ങൾ'],
    treeIntro: ['Explore verified family branches and the people connected to them.', 'സ്ഥിരീകരിച്ച കുടുംബശാഖകളും അവയിലെ അംഗങ്ങളെയും പരിചയപ്പെടുക.'],
    relationTitle: ['Find a relationship', 'കുടുംബബന്ധം കണ്ടെത്തുക'],
    relationInstructions: ['Enter two names or choose people from the tree.', 'രണ്ട് പേരുകൾ നൽകുക അല്ലെങ്കിൽ കുടുംബവൃക്ഷത്തിൽ നിന്ന് തിരഞ്ഞെടുക്കുക.'],
    relationFirst: ['First person', 'ആദ്യ വ്യക്തി'],
    relationSecond: ['Second person', 'രണ്ടാമത്തെ വ്യക്തി'],
    relationPick: ['Pick from tree', 'കുടുംബവൃക്ഷത്തിൽ നിന്ന് തിരഞ്ഞെടുക്കുക'],
    relationChooseFirst: ['Select the first person on the tree below.', 'താഴെയുള്ള കുടുംബവൃക്ഷത്തിൽ നിന്ന് ആദ്യ വ്യക്തിയെ തിരഞ്ഞെടുക്കുക.'],
    relationChooseSecond: ['Select the second person on the tree below.', 'താഴെയുള്ള കുടുംബവൃക്ഷത്തിൽ നിന്ന് രണ്ടാമത്തെ വ്യക്തിയെ തിരഞ്ഞെടുക്കുക.'],
    relationSelect: ['Select', 'തിരഞ്ഞെടുക്കുക'],
    relationCompare: ['Find relationship', 'ബന്ധം കണ്ടെത്തുക'],
    relationSwap: ['Swap people', 'ക്രമം മാറ്റുക'],
    relationTwoNames: ['Choose two people to compare.', 'താരതമ്യം ചെയ്യാൻ രണ്ട് വ്യക്തികളെ തിരഞ്ഞെടുക്കുക.'],
    relationAmbiguous: ['Several people match. Choose the entry with the correct branch and generation, or pick the person from the tree.', 'ഒന്നിലധികം പേരുകൾ കണ്ടെത്തി. ശരിയായ ശാഖയും തലമുറയും നോക്കി തിരഞ്ഞെടുക്കുക അല്ലെങ്കിൽ കുടുംബവൃക്ഷത്തിൽ നിന്ന് തിരഞ്ഞെടുക്കുക.'],
    relationNameMissing: ['No matching person was found in the tree.', 'കുടുംബവൃക്ഷത്തിൽ ആ വ്യക്തിയെ കണ്ടെത്തിയില്ല.'],
    relationSamePerson: ['Choose two different people.', 'വ്യത്യസ്തരായ രണ്ട് വ്യക്തികളെ തിരഞ്ഞെടുക്കുക.'],
    relationNoPath: ['The saved family tree does not show a connection between these people.', 'ഈ രണ്ട് വ്യക്തികൾ തമ്മിലുള്ള ബന്ധം കുടുംബവൃക്ഷത്തിൽ രേഖപ്പെടുത്തിയിട്ടില്ല.'],
    relationPath: ['Tree path', 'കുടുംബവൃക്ഷത്തിലെ ബന്ധക്രമം'],
    sampleTreeIntro: ['Select a person to see how they’re connected. Use the branch buttons to explore one line at a time.', 'കുടുംബബന്ധങ്ങൾ കാണാൻ ഒരാളെ തിരഞ്ഞെടുക്കുക. ഓരോ ശാഖയും പ്രത്യേകം തുറന്നുനോക്കാം.'],
    treeEmpty: ['The committee has not added any family tree records yet.', 'കുടുംബ സമിതി ഇതുവരെ കുടുംബവൃക്ഷത്തിൽ ആരെയും ചേർത്തിട്ടില്ല.'],
    treePermission: ['Firestore denied access to the family tree. Ask the committee to check the published rules.', 'കുടുംബവൃക്ഷം തുറക്കാൻ അനുമതി ലഭിച്ചില്ല. പ്രസിദ്ധീകരിച്ച നിയമങ്ങൾ പരിശോധിക്കാൻ സമിതിയോട് ആവശ്യപ്പെടുക.'],
    treeGeneration: ['Generation', 'തലമുറ'],
    directoryPermission: ['Firestore denied access to the directory. Ask the family committee to check the directory permissions.', 'ഡയറക്ടറി തുറക്കാൻ അനുമതി ലഭിച്ചില്ല. ഡയറക്ടറി അനുമതികൾ പരിശോധിക്കാൻ കുടുംബ സമിതിയോട് ആവശ്യപ്പെടുക.'],
    treeSpouse: ['Spouse', 'ജീവിതപങ്കാളി'],
    sampleFind: ['Find a person', 'ഒരാളെ കണ്ടെത്തുക'],
    sampleExpand: ['Expand all', 'എല്ലാം തുറക്കുക'],
    sampleCollapse: ['Collapse all', 'എല്ലാം ചുരുക്കുക'],
    sampleHideBranch: ['Hide branch', 'ശാഖ മറയ്ക്കുക'],
    sampleShowBranch: ['Show branch', 'ശാഖ കാണിക്കുക'],
    sampleGeneration1: ['1st generation', 'ഒന്നാം തലമുറ'],
    sampleGeneration2: ['2nd generation', 'രണ്ടാം തലമുറ'],
    sampleGeneration3: ['3rd generation', 'മൂന്നാം തലമുറ'],
    sampleGeneration4: ['4th generation', 'നാലാം തലമുറ'],
    sampleProfile: ['Selected person', 'തിരഞ്ഞെടുത്ത വ്യക്തി'],
    sampleViewProfile: ['View selected person', 'തിരഞ്ഞെടുത്ത വ്യക്തിയെ കാണുക'],
    sampleParent: ['Parent', 'മാതാവ് / പിതാവ്'],
    sampleSiblings: ['Siblings', 'സഹോദരങ്ങൾ'],
    sampleEarlierGenerations: ['Earlier generations', 'മുൻ തലമുറകൾ'],
    sampleNoMatch: ['No matching name. Try a first or last name.', 'പൊരുത്തപ്പെടുന്ന പേരില്ല. പേരിന്റെ ഒരു ഭാഗം ഉപയോഗിച്ച് വീണ്ടും തിരയുക.'],
    treeGestureHelp: ['Drag to move. Pinch to zoom on touch screens.', 'നീക്കാൻ വലിച്ചിടുക. വലുപ്പം മാറ്റാൻ രണ്ട് വിരലുകൾ ഉപയോഗിക്കുക.'],
    treeZoomControls: ['Tree zoom', 'കുടുംബവൃക്ഷത്തിന്റെ വലുപ്പം'],
    treeZoomIn: ['Zoom in', 'വലുതാക്കുക'],
    treeZoomOut: ['Zoom out', 'ചെറുതാക്കുക'],
    treeZoomReset: ['Reset', 'പുനഃക്രമീകരിക്കുക'],
    treeFindMe: ['Find me', 'എന്നെ കണ്ടെത്തുക'],
    treeShowSibling: ['Show', 'കാണിക്കുക'],
    treeHideSibling: ['Hide', 'മറയ്ക്കുക'],
    treeZoomFit: ['Fit tree', 'വൃക്ഷം ഒതുക്കുക'],
    loading: ['Loading…', 'ലോഡ് ചെയ്യുന്നു…'],
    approvedOnly: ['This page opens after the family committee approves your membership.', 'കുടുംബ സമിതി അംഗത്വം അംഗീകരിച്ച ശേഷം ഈ പേജ് ലഭ്യമാകും.'],
    signInFirst: ['Sign in with an approved family account to continue.', 'തുടരാൻ അംഗീകരിച്ച കുടുംബ അക്കൗണ്ട് ഉപയോഗിച്ച് സൈൻ ഇൻ ചെയ്യുക.'],
    loadError: ['Unable to load this page. Please try again.', 'ഈ പേജ് തുറക്കാൻ കഴിഞ്ഞില്ല. വീണ്ടും ശ്രമിക്കുക.'],
    noneFound: ['No relatives match your search.', 'തിരച്ചിലുമായി പൊരുത്തപ്പെടുന്ന അംഗങ്ങളില്ല.'],
    noBranches: ['Approved family members will appear here by branch.', 'അംഗീകൃത കുടുംബാംഗങ്ങൾ ഇവിടെ ശാഖ തിരിച്ച് കാണും.'],
    results: ['Results', 'ഫലങ്ങൾ'],
    call: ['Call', 'വിളിക്കുക'],
    parents: ['Parents', 'മാതാപിതാക്കൾ'],
    children: ['Children', 'മക്കൾ'],
    suggest: ['Suggest a family tree correction', 'കുടുംബവൃക്ഷത്തിൽ തിരുത്തൽ നിർദ്ദേശിക്കുക'],
    send: ['Send for review', 'പരിശോധനയ്ക്ക് അയയ്ക്കുക'],
    sent: ['Sent to the family committee.', 'കുടുംബ സമിതിക്ക് അയച്ചു.'],
    sendError: ['Unable to send. Please try again.', 'അയയ്ക്കാൻ കഴിഞ്ഞില്ല. വീണ്ടും ശ്രമിക്കുക.'],
    nameMl: ['Name in Malayalam (optional)', 'മലയാളത്തിലുള്ള പേര് (നിർബന്ധമില്ല)'],
    name: ['Full name', 'മുഴുവൻ പേര്'],
    signupName: ['Full name *', 'മുഴുവൻ പേര് *'],
    signupPhoto: ['Profile photo (optional)', 'പ്രൊഫൈൽ ചിത്രം (നിർബന്ധമില്ല)'],
    signupPhone: ['Phone number *', 'ഫോൺ നമ്പർ *'],
    signupAddress: ['Address / Location', 'വിലാസം / സ്ഥലം'],
    signupOccupation: ['Occupation', 'തൊഴിൽ'],
    signupBranch: ['Family branch *', 'കുടുംബശാഖ *'],
    chooseBranch: ['Select branch', 'ശാഖ തിരഞ്ഞെടുക്കുക'],
    chooseOptional: ['Select if known', 'അറിയാമെങ്കിൽ തിരഞ്ഞെടുക്കുക'],
    signupGeneration: ['Generation', 'തലമുറ'],
    signupBloodGroup: ['Blood group', 'രക്തഗ്രൂപ്പ്'],
    signupDob: ['Date of birth', 'ജനനത്തീയതി'],
    signupMaritalStatus: ['Marital status', 'വിവാഹസ്ഥിതി'],
    signupGender: ['Gender', 'ലിംഗം'],
    single: ['Single', 'അവിവാഹിതർ'],
    married: ['Married', 'വിവാഹിതർ'],
    widowed: ['Widowed', 'ജീവിതപങ്കാളി മരണപ്പെട്ടവർ'],
    male: ['Male', 'പുരുഷൻ'],
    female: ['Female', 'സ്ത്രീ'],
    signupAbout: ['About me', 'എന്നെക്കുറിച്ച്'],
    signupSharePhoto: ['Show my photo to registered relatives and on my family tree entry once my account is matched.', 'രജിസ്റ്റർ ചെയ്ത ബന്ധുക്കൾക്കും അക്കൗണ്ട് ബന്ധിപ്പിച്ച ശേഷം കുടുംബവൃക്ഷത്തിലും എന്റെ ചിത്രം കാണിക്കുക.'],
    signupShareDetails: ['After approval, share my phone, email, full address, birth date, marital status, blood group, occupation, and About with approved relatives.', 'അംഗീകാരത്തിനുശേഷം എന്റെ ഫോൺ, ഇമെയിൽ, മുഴുവൻ വിലാസം, ജനനത്തീയതി, വിവാഹസ്ഥിതി, രക്തഗ്രൂപ്പ്, തൊഴിൽ, വ്യക്തിഗത വിവരണം എന്നിവ അംഗീകൃത കുടുംബാംഗങ്ങളുമായി പങ്കിടുക.'],
    signupPrivacy: ['Registered relatives can see your name, branch, hometown, country and generation. You can change individual sharing options in Edit Profile.', 'രജിസ്റ്റർ ചെയ്ത കുടുംബാംഗങ്ങൾക്ക് നിങ്ങളുടെ പേര്, ശാഖ, സ്വദേശം, രാജ്യം, തലമുറ എന്നിവ കാണാം. പ്രൊഫൈൽ തിരുത്തുമ്പോൾ ഓരോ വിവരത്തിന്റെയും പങ്കിടൽ ക്രമീകരണങ്ങൾ മാറ്റാം.'],
    signupPhotoError: ['Choose a valid JPG, PNG, or WebP image under 10 MB.', '10 MB-യിൽ താഴെയുള്ള JPG, PNG അല്ലെങ്കിൽ WebP ചിത്രം തിരഞ്ഞെടുക്കുക.'],
    hometownOptional: ['Hometown (optional)', 'സ്വദേശം (നിർബന്ധമില്ല)'],
    countryOptional: ['Country (optional)', 'രാജ്യം (നിർബന്ധമില്ല)'],
    reviewInfo: ['The family committee reviews each request before granting directory access.', 'ഡയറക്ടറി ലഭ്യമാക്കുന്നതിനു മുമ്പ് കുടുംബ സമിതി ഓരോ അപേക്ഷയും പരിശോധിക്കും.'],
    email: ['Email address', 'ഇമെയിൽ വിലാസം'],
    password: ['Password', 'പാസ്‌വേഡ്'],
    reset: ['Forgot your password?', 'പാസ്‌വേഡ് മറന്നോ?'],
    resetSent: ['If an account exists for that address, check your email for the reset link.', 'ആ വിലാസത്തിന് അക്കൗണ്ട് ഉണ്ടെങ്കിൽ, പാസ്‌വേഡ് മാറ്റാനുള്ള ലിങ്ക് ഇമെയിലിൽ പരിശോധിക്കുക.'],
    signInIntro: ['Sign in to view your family profile.', 'കുടുംബ പ്രൊഫൈൽ കാണാൻ സൈൻ ഇൻ ചെയ്യുക.'],
    request: ['Request Membership', 'അംഗത്വത്തിന് അപേക്ഷിക്കുക'],
    working: ['Please wait…', 'ദയവായി കാത്തിരിക്കുക…'],
    authError: ['Unable to continue. Check your details and try again.', 'തുടരാൻ കഴിഞ്ഞില്ല. വിവരങ്ങൾ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.'],
    existingEmail: ['You already have an account. Sign in or request a password reset.', 'നിങ്ങൾക്ക് നിലവിൽ ഒരു അക്കൗണ്ട് ഉണ്ട്. സൈൻ ഇൻ ചെയ്യുക അല്ലെങ്കിൽ പാസ്‌വേഡ് മാറ്റുക.'],
    weakPassword: ['Use a password with at least six characters.', 'കുറഞ്ഞത് ആറു അക്ഷരങ്ങളുള്ള പാസ്‌വേഡ് ഉപയോഗിക്കുക.']
};

let language = localStorage.getItem('app_lang') === 'ml' ? 'ml' : 'en';

export function translate(key: string): string {
    return copy[key]?.[language === 'ml' ? 1 : 0] ?? key;
}

const navigation: Record<string, string> = {
    'index.html': 'home', 'about.html': 'about', 'family-tree.html': 'tree',
    'events.html': 'events', 'gallery.html': 'gallery', 'announcements.html': 'announcements',
    'donations.html': 'donations', 'contact.html': 'contact', 'members.html': 'members',
    'directory.html': 'find', 'login.html': 'signIn'
};

function refresh() {
    document.documentElement.lang = language;
    for (const element of document.querySelectorAll<HTMLElement>('[data-copy]')) {
        element.textContent = translate(element.dataset.copy || '');
    }
    for (const element of document.querySelectorAll('body > nav a, body > header nav a')) {
        const key = navigation[element.getAttribute('href') || ''];
        if (key && !element.querySelector('img') && !element.closest('[data-copy]')) {
            element.textContent = translate(key);
        }
    }
    const button = document.getElementById('family-language');
    if (button) {
        const english = language === 'ml';
        button.textContent = english ? 'English' : 'മലയാളം';
        button.lang = english ? 'en' : 'ml';
        button.setAttribute('aria-label', english ? 'Switch to English' : 'Switch to Malayalam');
    }
    document.dispatchEvent(new Event('familylanguagechange'));
}

export function refreshFamilyLanguage() {
    refresh();
}

document.addEventListener('familynavchange', refresh);

const switchHost = document.querySelector('footer [data-family-language-slot]');
if (switchHost && !document.getElementById('family-language')) {
    const button = document.createElement('button');
    button.id = 'family-language';
    button.type = 'button';
    button.className = 'language-switch';
    button.addEventListener('click', () => {
        language = language === 'ml' ? 'en' : 'ml';
        localStorage.setItem('app_lang', language);
        refresh();
    });
    switchHost.append(button);
}
refresh();
