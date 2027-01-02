export const smokeCases = [
  {
    name: 'environment-module-ready',
    area: 'engine',
    steps: [
      { session: 'gm', operation: 'environment', expect: { moduleActive: true, userIsGM: true } },
      {
        session: 'player',
        operation: 'environment',
        expect: { moduleActive: true, userIsGM: false },
      },
    ],
  },
  {
    name: 'fixture-actor-ownership',
    area: 'engine',
    fixture: true,
    steps: [
      { session: 'gm', operation: 'actor', expect: { actorType: 'character', ownedByRun: true } },
      { session: 'player', operation: 'actor', expect: { actorType: 'character', isOwner: true } },
    ],
  },
  {
    name: 'creation-entrypoint-rendered',
    area: 'engine',
    fixture: true,
    steps: [
      { session: 'gm', operation: 'creationButton', expect: { visible: true } },
      { session: 'player', operation: 'creationButton', expect: { visible: true } },
    ],
  },
];

export const creationCases = [
  {
    name: 'creation-ancestry-heritage',
    area: 'creation',
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardCoreAudit',
        expect: { ancestrySelected: true, heritageSelected: true, everyCatalogNonempty: true },
      },
    ],
  },
  {
    name: 'creation-background-class',
    area: 'creation',
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardCoreAudit',
        expect: { backgroundSelected: true, classSelected: true, everyCatalogNonempty: true },
      },
    ],
  },
  {
    name: 'creation-active-class-catalog',
    area: 'creation',
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardClassCatalogAudit',
        expect: {
          catalogNonempty: true,
          allClassesSelected: true,
          uniqueClassSlugs: true,
          everyClassHasCoreSteps: true,
        },
      },
    ],
  },
  {
    name: 'creation-ancestry-heritage-catalog',
    area: 'creation',
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardAncestryHeritageCatalogAudit',
        expect: {
          catalogNonempty: true,
          allAncestriesSelected: true,
          everyAncestryHasHeritage: true,
          allHeritageRelationshipsSelected: true,
        },
      },
    ],
  },
  {
    name: 'creation-background-catalog',
    area: 'creation',
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardBackgroundCatalogAudit',
        expect: { catalogNonempty: true, allBackgroundsSelected: true },
      },
    ],
  },
  {
    name: 'creation-class-subclass-catalog',
    area: 'creation',
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardClassSubclassCatalogAudit',
        expect: {
          catalogNonempty: true,
          allClassesSelected: true,
          everyTaggedClassHasSubclass: true,
          allSubclassesSelected: true,
          allSubclassChoicesSelected: true,
        },
      },
    ],
  },
  {
    name: 'creation-edit-existing',
    area: 'creation',
    fixture: true,
    steps: [{ session: 'gm', operation: 'wizardPersistenceAudit', expect: { persisted: true } }],
  },
  {
    name: 'creation-pending-choices',
    area: 'creation',
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardPendingChoiceAudit',
        expect: { conditionalChoiceDetected: true, incompleteBeforeChoice: true },
      },
    ],
  },
  {
    name: 'creation-scholar-wizard-skill-overlap',
    area: 'creation',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardScholarSkillChoiceAudit',
        expect: { arcanaSelectable: true, arcanaSelected: true, replacementSkillGranted: true },
      },
    ],
  },
  {
    name: 'creation-fighter-skill-choice-placement',
    area: 'creation',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardFighterSkillChoiceAudit',
        expect: {
          shownInSkills: true,
          absentFromFeatChoices: true,
          selectedWithoutRedundantSourceLabel: true,
        },
      },
    ],
  },
  {
    name: 'creation-equipment-budget-remainder',
    area: 'creation',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'creationEquipmentBudgetRemainderAudit',
        expect: { equipmentCreated: true, exactRemainderAdded: true },
      },
    ],
  },
];

export const plannerCases = [
  {
    name: 'planner-active-class-catalog',
    area: 'planner',
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'plannerClassCatalogAudit',
        expect: {
          catalogNonempty: true,
          allClassesOpened: true,
          everyClassHasAllLevels: true,
          everyClassHasClassifiedLevels: true,
          everyClassRenderedCheckpoints: true,
        },
      },
    ],
  },
  {
    name: 'planner-levels-2-through-20',
    area: 'planner',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'plannerLevelsAudit',
        expect: { allLevelsRepresented: true, level20Visited: true, levelCount: 19 },
      },
    ],
  },
  {
    name: 'planner-validation',
    area: 'planner',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'plannerValidationAudit',
        expect: { everyLevelClassified: true, hasIncompleteLevel: true },
      },
    ],
  },
  {
    name: 'planner-import-export',
    area: 'planner',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'plannerImportExportAudit',
        expect: { exported: true, imported: true },
      },
    ],
  },
  {
    name: 'planner-clear-level',
    area: 'planner',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'plannerClearLevelAudit',
        expect: { populated: true, cleared: true },
      },
    ],
  },
  {
    name: 'planner-custom-choices',
    area: 'planner',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'plannerCustomChoicesAudit',
        expect: { opened: true, controlsVisible: true },
      },
    ],
  },
];

export const applyCases = [
  {
    name: 'apply-single-level',
    area: 'apply',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'applySingleLevelAudit',
        expect: { applied: true, messageCount: 1, levelUpdated: true },
      },
    ],
  },
  {
    name: 'apply-multiple-levels',
    area: 'apply',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'applyMultipleLevelsAudit',
        expect: { applied: true, messageCount: 3 },
      },
    ],
  },
  {
    name: 'apply-cancel',
    area: 'apply',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'applyCancelAudit',
        expect: { cancelled: true, unchanged: true },
      },
    ],
  },
  {
    name: 'apply-chat-summary',
    area: 'apply',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'applyChatSummaryAudit',
        expect: { actorNamed: true, levelNamed: true, whispered: true },
      },
    ],
  },
  {
    name: 'apply-failure-atomicity',
    area: 'apply',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'applyFailureAtomicityAudit',
        expectedBrowserError: 'Injected live-test chat failure',
        expect: { failed: true, actorUnchanged: true, noMessage: true },
      },
    ],
  },
];

export const issueRegressionCases = [
  {
    name: 'issue-104-repertoire-spell-swap',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    steps: [
      {
        session: 'gm',
        operation: 'issue104RepertoireSwapAudit',
        expect: {
          sameRank: true,
          sameEntry: true,
          originalRemoved: true,
          replacementCreated: true,
        },
      },
    ],
  },
  {
    name: 'issue-105-undead-advanced-bloodline',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    steps: [
      {
        session: 'gm',
        operation: 'issue105UndeadAdvancedBloodlineAudit',
        expect: { drainLifeApplied: true, greaterSpellAbsent: true },
      },
    ],
  },
  {
    name: 'issue-106-gradual-intelligence-partial',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    steps: [
      {
        session: 'gm',
        operation: 'issue106GradualIntelligenceAudit',
        expect: { noSkillPrompt: true, noLanguagePrompt: true },
      },
    ],
  },
  {
    name: 'creation-warrior-of-legend-class-archetype',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardWarriorOfLegendAudit',
        expect: {
          optionShown: true,
          selectionPersisted: true,
          skillsGrantedInWizard: true,
          itemApplied: true,
          skillsTrained: true,
          dedicationRequiredAtLevel2: true,
        },
      },
    ],
  },
  {
    name: 'planner-multitalented-dedication',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'plannerMultitalentedAudit',
        expect: { choiceOffered: true, dedicationsSelectable: true, noDedicationLock: true },
      },
    ],
  },
  {
    name: 'creation-runelord-skips-thesis',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardRunelordThesisAudit',
        expect: { thesisShownForOtherSchools: true, thesisHiddenForRunelord: true },
      },
    ],
  },
  {
    name: 'grants-munitions-crafter-formulas-once',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    steps: [
      {
        session: 'gm',
        operation: 'munitionsCrafterFormulaAudit',
        expect: { onlyMunitionsFormulas: true, choiceCount: 4 },
      },
    ],
  },
  {
    name: 'planner-advanced-devotion-champion-feat',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'plannerAdvancedDevotionAudit',
        expect: { championFeatChoiceOffered: true, onlyChampionFeats: true, capsAtHalfLevel: true },
      },
    ],
  },
  {
    name: 'creation-classless-class-archetypes',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardClasslessArchetypeAudit',
        expect: {
          sorcererOffered: true,
          druidOffered: true,
          wizardOffered: true,
          itemApplied: true,
          dedicationRequiredAtLevel2: true,
        },
      },
    ],
  },
  {
    name: 'creation-gladiator-single-lore',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'wizardGladiatorLoreAudit',
        expect: { singleLore: true, matchesStructuredLore: true },
      },
    ],
  },
  {
    name: 'prerequisite-seneschal-witch',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    steps: [
      {
        session: 'gm',
        operation: 'seneschalPrerequisiteAudit',
        expect: { metWithSeneschal: true, unmetWithoutSeneschal: true },
      },
    ],
  },
  {
    name: 'issue-138-patron-entry',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'dedicationPatronEntryAudit',
        expect: {
          separateCantripPicker: false,
          prompts: '',
          entries: 1,
          tradition: 'occult',
          prepared: 'prepared',
          spells: 'Daze, Shield',
          slots: '1/0/0/0/0',
        },
      },
    ],
  },
  {
    name: 'issue-138-patron-change',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'dedicationPatronChangeAudit',
        expect: {
          level2: 'Daze',
          level4: 'Bless',
          noticeCount: 1,
          noticeNamesSpells: true,
        },
      },
    ],
  },
  {
    name: 'issue-138-breadth-slots',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'dedicationBreadthAudit',
        expect: {
          tradition: 'arcane',
          slots: '2/2/1/1/0',
        },
      },
    ],
  },
  {
    name: 'issue-138-tradition-prerequisites',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    steps: [
      {
        session: 'gm',
        operation: 'dedicationPrerequisiteAudit',
        expect: {
          expertWitchWithMaster: true,
          expertWitchWithExpert: false,
          masterWitchWithLegendary: true,
          expertSummonerWithMaster: true,
          masterSummonerWithMaster: false,
        },
      },
    ],
  },
  {
    name: 'issue-138-summoner',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'dedicationSummonerAudit',
        expect: {
          eidolonChoices: 1,
          prompts: '',
          eidolonOnSheet: true,
          entriesAtLevel2: 0,
          tradition: 'primal',
          prepared: 'spontaneous',
          spells: 'Heal, Light, Tangle Vine',
          slots: '2/1/0/0/0',
        },
      },
    ],
  },
  {
    name: 'issue-138-eldritch-archer',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'featOwnSpellcastingAudit',
        expect: {
          cantripRequested: true,
          entries: 1,
          tradition: 'divine',
          prepared: 'spontaneous',
          ability: 'cha',
          spells: 'Divine Lance',
          slots: '1/0/0/0/0',
        },
      },
    ],
  },
  {
    name: 'issue-139-reapply-warning',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'creationReapplyWarningAudit',
        expect: {
          warnedOnFreshSheet: false,
          warned: true,
          listed: 'Angelkin, Daze, Longsword',
          unchangedAfterNo: true,
        },
      },
    ],
  },
  {
    name: 'issue-139-creation-grants',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'creationGrantsAudit',
        expect: {
          gateSkills: '',
          multilingualLanguages: 2,
          apparitionsFound: true,
          apparitionsWithoutLores: '',
          apparitionsWithoutSpells: '',
          apparitionsWithoutVesselSpell: '',
        },
      },
    ],
  },
  {
    name: 'issue-139-language-rarity',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    steps: [
      {
        session: 'player',
        operation: 'plannerLanguageRarityAudit',
        expect: {
          worldHasSecretLanguages: true,
          commonOffered: true,
          secretOffered: '',
        },
      },
    ],
  },
  {
    name: 'issue-140-skill-choice',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'featSkillChoiceAudit',
        expect: {
          offered: 'diplomacy-expert, intimidation-expert',
          prompts: '',
          diplomacy: 2,
          intimidation: 1,
        },
      },
    ],
  },
  {
    name: 'issue-140-planner-choices',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'featPlannerChoicesAudit',
        expect: {
          ordersOffered: true,
          ownOrderOffered: false,
          languageChoices: 2,
        },
      },
    ],
  },
  {
    name: 'issue-140-cantrip-expansion',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'cantripExpansionAudit',
        expect: {
          picksAsked: 0,
          clericCantrips: 7,
          fontCantrips: 5,
        },
      },
    ],
  },
  {
    name: 'issue-140-signature-cantrips',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'signatureCantripAudit',
        expect: {
          firstRankCandidates: 'Fear',
        },
      },
    ],
  },
  {
    name: 'issue-140-passive-formulas',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    steps: [
      {
        session: 'gm',
        operation: 'passiveFormulaFeatsAudit',
        expect: {
          passiveFeatsAsking: '',
          magicalCraftingAsks: true,
        },
      },
    ],
  },
  {
    name: 'planner-applies-level-once',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'planAppliedOnceAudit',
        expect: { level: 2, confirmations: 1, messages: 1 },
      },
    ],
  },
  {
    name: 'issue-141-unanswered-breakthrough',
    area: 'apply',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'unansweredBreakthroughAudit',
        expect: {
          dismissed: 'Breakthrough Innovation',
          applied: true,
          applyPrompts: '',
          selection: true,
          granted: 'Hyper Boosters',
          copies: 1,
          speedGain: 5,
        },
      },
    ],
  },
  {
    name: 'issue-141-unanswered-gate-expand',
    area: 'apply',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'unansweredGateAudit',
        choices: { 'kinetic-gate:first-threshold': { value: 'expand' }, element: { value: 'water' } },
        expect: {
          dismissed: "Gate's Threshold",
          applied: true,
          // The plan has no junction, so PF2e still asks for that one.
          applyPrompts: 'Gate Junction',
          name: "Gate's Threshold (Expand the Portal: Water)",
          granted: 'Gate Junction',
        },
      },
    ],
  },
  {
    name: 'issue-141-unanswered-gate-fork',
    area: 'apply',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'unansweredGateAudit',
        choices: {
          'kinetic-gate:first-threshold': { value: 'fork' },
          elementFork: { value: 'Compendium.pf2e.classfeatures.Item.PfeDtJBJdUun0THS' },
          impulseOne: { value: 'Compendium.pf2e.feats-srd.Item.vS3GSv6ndGmh8FXz' },
        },
        expect: {
          dismissed: "Gate's Threshold",
          applied: true,
          applyPrompts: '',
          name: "Gate's Threshold (Fork the Path: Fire Gate)",
          granted: 'Fire Gate',
        },
      },
    ],
  },
];

export const variantCases = [
  {
    name: 'variant-free-archetype',
    area: 'variants',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'variantFreeArchetypeAudit',
        expect: { enabled: true, level2SlotVisible: true },
      },
    ],
  },
  {
    name: 'variant-ancestral-paragon',
    area: 'variants',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'variantAncestralParagonAudit',
        expect: { enabled: true, level3SlotVisible: true },
      },
    ],
  },
  {
    name: 'variant-mythic',
    area: 'variants',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'variantMythicAudit',
        expect: {
          enabled: true,
          level2SlotVisible: true,
          level1CallingSlotVisible: true,
          onlyNativeCallings: true,
          callingSelectedAndSaved: true,
          callingSummaryVisible: true,
          callingSurvivesReopen: true,
          callingClearedAndSaved: true,
          callingAppliedToNativeSlot: true,
          callingNativeCategory: true,
          level1Actor: true,
        },
      },
    ],
  },
  {
    name: 'variant-abp',
    area: 'variants',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'variantAbpAudit',
        expect: { enabled: true, level3SectionVisible: true },
      },
    ],
  },
  {
    name: 'variant-gradual-boosts',
    area: 'variants',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'variantGradualBoostsAudit',
        expect: { enabled: true, level2BoostVisible: true, boostCount: 1 },
      },
    ],
  },
  {
    name: 'variant-dual-class',
    area: 'variants',
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'variantDualClassAudit',
        expect: { enabled: true, secondarySelected: true, level2SlotVisible: true },
      },
    ],
  },
];

export const spellPreparationCases = [
  {
    name: 'spellbook-entrypoint',
    area: 'spell-preparation',
    fixture: 'spellbook',
    steps: [
      {
        session: 'gm',
        operation: 'spellbookEntrypointAudit',
        expect: {
          preparationRendered: true,
          levelerButtonVisible: true,
          pickerOpened: true,
          exactRank: true,
          multiSelect: true,
        },
      },
    ],
  },
  {
    name: 'spellbook-filtering',
    area: 'spell-preparation',
    fixture: 'spellbook',
    steps: [
      {
        session: 'gm',
        operation: 'spellbookFilteringAudit',
        expect: {
          catalogNonempty: true,
          exactRankOnly: true,
          traditionCompatible: true,
          lockedFiltersVisible: true,
          searchNarrows: true,
        },
      },
    ],
  },
  {
    name: 'spellbook-duplicate-prevention',
    area: 'spell-preparation',
    fixture: 'spellbook',
    steps: [
      {
        session: 'gm',
        operation: 'spellbookDuplicatePreventionAudit',
        expect: {
          spellAdded: true,
          takenVisible: true,
          takenDisabled: true,
          duplicateBlocked: true,
        },
      },
    ],
  },
];

export const deityGuidanceCases = [
  {
    name: 'deity-guidance-gm-window-to-cleric',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'deityGuidanceTabAudit',
        expect: {
          allListed: true,
          lastGroup: 'Other',
          worldDeityUnderOther: true,
          rarityControls: 0,
          searchGroups: 'Core Gods',
          searchShowsCoreGods: true,
        },
      },
      {
        session: 'gm',
        operation: 'deityGuidanceExclusiveAudit',
        expect: {
          savedCoreGodsOnly: true,
        },
      },
      {
        session: 'player',
        operation: 'deityStepAudit',
        classSlug: 'cleric',
        report: ['unknown', 'categories', 'onlyCoreGodsPickable', 'blockedShown'],
        expect: {
          isGM: false,
          unknown: 0,
          categories: 'covenant, deity, pantheon',
          onlyCoreGodsPickable: true,
          blockedShown: true,
        },
      },
    ],
  },
  {
    name: 'deity-guidance-champion-hidden',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'configureDeityGuidance',
        guidance: 'mixed',
        expect: {
          configured: true,
        },
      },
      {
        session: 'player',
        operation: 'deityStepAudit',
        classSlug: 'champion',
        report: [
          'unknown',
          'categories',
          'first',
          'blockedShown',
          'abadarShown',
          'fromDisallowedBook',
        ],
        expect: {
          isGM: false,
          unknown: 0,
          categories: 'covenant, deity, pantheon',
          first: 'Shelyn',
          blockedShown: false,
          abadarShown: false,
          fromDisallowedBook: 0,
        },
      },
    ],
  },
  {
    name: 'deity-guidance-wizard-feat',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'gm',
        operation: 'configureDeityGuidance',
        guidance: 'exclusive',
        expect: {
          configured: true,
        },
      },
      {
        session: 'player',
        operation: 'deityFeatChoiceAudit',
        report: ['unknown', 'categories', 'onlyCoreGodsPickable', 'blockedShown'],
        expect: {
          isGM: false,
          unknown: 0,
          categories: 'deity',
          onlyCoreGodsPickable: true,
          blockedShown: true,
          listedAfterPick: true,
          changeable: true,
        },
      },
    ],
  },
  {
    name: 'deity-guidance-planner-feat',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'configureDeityGuidance',
        guidance: 'exclusive',
        expect: {
          configured: true,
        },
      },
      {
        session: 'player',
        operation: 'deityPlannerChoiceAudit',
        pick: 'Pharasma',
        report: ['unknown', 'categories', 'onlyCoreGodsPickable', 'blockedShown'],
        expect: {
          isGM: false,
          unknown: 0,
          categories: 'deity',
          onlyCoreGodsPickable: true,
          blockedShown: true,
          shownAfterPick: true,
        },
      },
      {
        session: 'gm',
        operation: 'deityPlannerApplyAudit',
        stillListed: true,
        expect: { prompts: '', feat: true, deities: 'Pharasma', stillListed: true },
      },
    ],
  },
  {
    name: 'deity-guidance-planner-sanctification',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'configureDeityGuidance',
        guidance: 'exclusive',
        expect: {
          configured: true,
        },
      },
      {
        session: 'player',
        operation: 'deityPlannerChoiceAudit',
        pick: 'Abadar',
        report: ['unknown', 'categories', 'onlyCoreGodsPickable', 'blockedShown'],
        expect: {
          isGM: false,
          unknown: 0,
          categories: 'deity',
          onlyCoreGodsPickable: true,
          blockedShown: true,
          shownAfterPick: true,
        },
      },
      {
        session: 'gm',
        operation: 'deityPlannerApplyAudit',
        expect: { prompts: 'Mortal Herald Dedication', feat: true, deities: 'Abadar' },
      },
    ],
  },
  {
    name: 'deity-guidance-existing-planner',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'player',
        operation: 'deityExistingPlannerAudit',
        expect: {
          isGM: false,
          withoutDeity: true,
          withPlannedDeity: false,
          withoutAgain: true,
          withOwnedDeity: false,
          dedicationAsks: false,
          dedicationTrainsDeitySkill: true,
        },
      },
      {
        session: 'gm',
        operation: 'deityPlannerApplyAudit',
        expect: { prompts: '', feat: true, deities: 'Torag' },
      },
    ],
  },
  {
    name: 'deity-guidance-existing-wizard',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: true,
    steps: [
      {
        session: 'player',
        operation: 'deityExistingWizardAudit',
        expect: {
          featBefore: true,
          subclassBefore: true,
          featAfter: false,
          subclassAfter: false,
        },
      },
    ],
  },
  {
    name: 'deity-guidance-planner-hidden',
    area: 'issues',
    profiles: ['foundry14-pf2e', 'foundry14-pf2e-sf2e-anachronism'],
    fixture: 'planner',
    steps: [
      {
        session: 'gm',
        operation: 'configureDeityGuidance',
        guidance: 'mixed',
        expect: {
          configured: true,
        },
      },
      {
        session: 'player',
        operation: 'deityPlannerChoiceAudit',
        report: [
          'unknown',
          'categories',
          'first',
          'blockedShown',
          'abadarShown',
          'fromDisallowedBook',
        ],
        expect: {
          isGM: false,
          unknown: 0,
          categories: 'deity',
          first: 'Shelyn',
          blockedShown: false,
          abadarShown: false,
          fromDisallowedBook: 0,
        },
      },
    ],
  },
];

export const fullCases = [
  ...smokeCases,
  ...creationCases,
  ...plannerCases,
  ...applyCases,
  ...variantCases,
  ...spellPreparationCases,
  ...issueRegressionCases,
  ...deityGuidanceCases,
];
