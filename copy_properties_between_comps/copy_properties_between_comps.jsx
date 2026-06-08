// ============================================================
// After Effects ExtendScript
//
// Copie les transformations et leurs images clés depuis
// une composition de référence vers les autres compositions
// présentes dans le dossier "Compositions".
// ============================================================

(function () {

  // ── Paramètres ─────────────────────────────────────────────

  var COMP_FOLDER_NAME = "Compositions";
  var SOURCE_LAYER_INDEX = 1;

  // Utilisation des matchNames pour fonctionner dans toutes
  // les langues d’After Effects.
  var TRANSFORM_PROPS = [
    {
      label: "Point d’ancrage",
      matchName: "ADBE Anchor Point"
    },
    {
      label: "Position",
      matchName: "ADBE Position"
    },
    {
      label: "Échelle",
      matchName: "ADBE Scale"
    },
    {
      label: "Rotation",
      matchName: "ADBE Rotate Z"
    },
    {
      label: "Opacité",
      matchName: "ADBE Opacity"
    }
  ];

  var proj = app.project;

  if (!proj) {
    alert("Aucun projet After Effects ouvert.");
    return;
  }

  // ── 1. Trouver le dossier Compositions ────────────────────

  var compFolder = null;

  for (var i = 1; i <= proj.numItems; i++) {
    var projectItem = proj.item(i);

    if (
      projectItem instanceof FolderItem &&
      projectItem.name === COMP_FOLDER_NAME
    ) {
      compFolder = projectItem;
      break;
    }
  }

  if (!compFolder) {
    alert(
      'Dossier "' +
      COMP_FOLDER_NAME +
      '" introuvable dans le projet.'
    );
    return;
  }

  // ── 2. Récupérer les compositions du dossier ──────────────

  var comps = [];

  for (var j = 1; j <= proj.numItems; j++) {
    var item = proj.item(j);

    if (
      item instanceof CompItem &&
      item.parentFolder === compFolder
    ) {
      comps.push(item);
    }
  }

  comps.sort(function (a, b) {
    var nameA = a.name.toLowerCase();
    var nameB = b.name.toLowerCase();

    if (nameA < nameB) return -1;
    if (nameA > nameB) return 1;

    return 0;
  });

  if (comps.length < 2) {
    alert(
      'Il faut au moins deux compositions dans le dossier "' +
      COMP_FOLDER_NAME +
      '".'
    );
    return;
  }

  // ── 3. Choisir la composition de référence ────────────────

  var compNames = [];

  for (var n = 0; n < comps.length; n++) {
    compNames.push(comps[n].name);
  }

  var dlg = new Window(
    "dialog",
    "Copier les transformations"
  );

  dlg.orientation = "column";
  dlg.alignChildren = "fill";

  dlg.add(
    "statictext",
    undefined,
    "Composition de référence :"
  );

  var dropdown = dlg.add(
    "dropdownlist",
    undefined,
    compNames
  );

  dropdown.selection = 0;

  dlg.add(
    "statictext",
    undefined,
    "Les transformations du calque " +
    SOURCE_LAYER_INDEX +
    " seront copiées vers les autres compositions.",
    {
      multiline: true
    }
  );

  var btnGrp = dlg.add("group");
  btnGrp.alignment = "right";

  btnGrp.add(
    "button",
    undefined,
    "Annuler",
    {
      name: "cancel"
    }
  );

  btnGrp.add(
    "button",
    undefined,
    "Copier",
    {
      name: "ok"
    }
  );

  var dialogResult = dlg.show();

  // 1 correspond au bouton OK.
  // Toute autre valeur signifie que l’utilisateur a annulé.
  if (dialogResult !== 1) {
    return;
  }

  if (!dropdown.selection) {
    alert("Aucune composition sélectionnée.");
    return;
  }

  var refIndex = dropdown.selection.index;
  var refComp = comps[refIndex];

  // ── 4. Vérifier le calque de référence ────────────────────

  if (refComp.numLayers < SOURCE_LAYER_INDEX) {
    alert(
      'La composition "' +
      refComp.name +
      '" ne possède aucun calque à l’index ' +
      SOURCE_LAYER_INDEX +
      "."
    );
    return;
  }

  var refLayer = refComp.layer(SOURCE_LAYER_INDEX);

  var srcTransform = refLayer.property(
    "ADBE Transform Group"
  );

  if (!srcTransform) {
    alert(
      "Impossible de récupérer les transformations du calque :\n" +
      refLayer.name
    );
    return;
  }

  // ── 5. Fonction de copie d’une propriété ──────────────────

  function copyProperty(srcProp, dstProp) {

    if (!srcProp || !dstProp) {
      return false;
    }

    // Désactiver temporairement l’expression de destination,
    // car elle peut empêcher setValue() de fonctionner.
    try {
      if (dstProp.canSetExpression) {
        dstProp.expressionEnabled = false;
      }
    } catch (expressionError) {}

    // Supprimer les images clés existantes.
    while (dstProp.numKeys > 0) {
      dstProp.removeKey(1);
    }

    // Propriété animée.
    if (srcProp.numKeys > 0) {

      for (var k = 1; k <= srcProp.numKeys; k++) {

        var keyTime = srcProp.keyTime(k);
        var keyValue = srcProp.keyValue(k);

        var destinationKey = dstProp.addKey(keyTime);

        dstProp.setValueAtKey(
          destinationKey,
          keyValue
        );

        // Interpolation temporelle.
        try {
          dstProp.setInterpolationTypeAtKey(
            destinationKey,
            srcProp.keyInInterpolationType(k),
            srcProp.keyOutInterpolationType(k)
          );
        } catch (interpolationError) {}

        // Vitesse et influence.
        try {
          dstProp.setTemporalEaseAtKey(
            destinationKey,
            srcProp.keyInTemporalEase(k),
            srcProp.keyOutTemporalEase(k)
          );
        } catch (easeError) {}

        // Tangentes spatiales, notamment pour Position.
        try {
          if (srcProp.isSpatial && dstProp.isSpatial) {
            dstProp.setSpatialTangentsAtKey(
              destinationKey,
              srcProp.keyInSpatialTangent(k),
              srcProp.keyOutSpatialTangent(k)
            );
          }
        } catch (spatialError) {}

        try {
          dstProp.setSpatialAutoBezierAtKey(
            destinationKey,
            srcProp.keySpatialAutoBezier(k)
          );
        } catch (spatialAutoBezierError) {}

        try {
          dstProp.setSpatialContinuousAtKey(
            destinationKey,
            srcProp.keySpatialContinuous(k)
          );
        } catch (spatialContinuousError) {}

        try {
          dstProp.setTemporalAutoBezierAtKey(
            destinationKey,
            srcProp.keyTemporalAutoBezier(k)
          );
        } catch (temporalAutoBezierError) {}

        try {
          dstProp.setTemporalContinuousAtKey(
            destinationKey,
            srcProp.keyTemporalContinuous(k)
          );
        } catch (temporalContinuousError) {}

        try {
          dstProp.setRovingAtKey(
            destinationKey,
            srcProp.keyRoving(k)
          );
        } catch (rovingError) {}
      }

    } else {

      // Propriété statique.
      dstProp.setValue(srcProp.value);
    }

    // Copier aussi l’expression présente sur la source.
    try {
      if (
        srcProp.canSetExpression &&
        dstProp.canSetExpression
      ) {
        dstProp.expression = srcProp.expression;
        dstProp.expressionEnabled =
          srcProp.expressionEnabled;
      }
    } catch (copyExpressionError) {}

    return true;
  }

  // ── 6. Copier vers les compositions cibles ────────────────

  app.beginUndoGroup(
    "Copier transformations vers toutes les compositions"
  );

  var successCount = 0;
  var errorList = [];

  try {

    for (var c = 0; c < comps.length; c++) {

      var targetComp = comps[c];

      // Ignorer la composition de référence.
      if (targetComp === refComp) {
        continue;
      }

      if (targetComp.numLayers < SOURCE_LAYER_INDEX) {
        errorList.push(
          targetComp.name +
          " : aucun calque à l’index " +
          SOURCE_LAYER_INDEX
        );
        continue;
      }

      var targetLayer = targetComp.layer(
        SOURCE_LAYER_INDEX
      );

      var dstTransform = targetLayer.property(
        "ADBE Transform Group"
      );

      if (!dstTransform) {
        errorList.push(
          targetComp.name +
          ' : transformations introuvables sur "' +
          targetLayer.name +
          '"'
        );
        continue;
      }

      var copiedProperties = 0;

      for (
        var p = 0;
        p < TRANSFORM_PROPS.length;
        p++
      ) {

        var propertyInfo = TRANSFORM_PROPS[p];

        var srcProp = srcTransform.property(
          propertyInfo.matchName
        );

        var dstProp = dstTransform.property(
          propertyInfo.matchName
        );

        if (!srcProp) {
          errorList.push(
            targetComp.name +
            " : propriété source introuvable — " +
            propertyInfo.label
          );
          continue;
        }

        if (!dstProp) {
          errorList.push(
            targetComp.name +
            " : propriété cible introuvable — " +
            propertyInfo.label
          );
          continue;
        }

        try {

          if (copyProperty(srcProp, dstProp)) {
            copiedProperties++;
          }

        } catch (copyError) {

          errorList.push(
            targetComp.name +
            " : erreur sur " +
            propertyInfo.label +
            " — " +
            copyError.toString()
          );
        }
      }

      if (copiedProperties > 0) {
        successCount++;
      } else {
        errorList.push(
          targetComp.name +
          " : aucune propriété copiée"
        );
      }
    }

  } catch (generalError) {

    errorList.push(
      "Erreur générale : " +
      generalError.toString()
    );

  } finally {

    app.endUndoGroup();
  }

  // ── 7. Rapport ─────────────────────────────────────────────

  var msg =
    'Transformations copiées depuis "' +
    refComp.name +
    '"\n\n';

  msg +=
    "✓ " +
    successCount +
    " composition(s) mise(s) à jour";

  if (errorList.length > 0) {

    msg += "\n\n⚠ Erreurs :\n";

    for (var e = 0; e < errorList.length; e++) {
      msg += "• " + errorList[e] + "\n";
    }
  }

  alert(msg);

})();
