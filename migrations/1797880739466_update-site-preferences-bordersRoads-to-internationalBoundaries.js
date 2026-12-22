exports.shorthands = undefined

exports.up = async (pgm) => {
  // Updates the values in the jsonb column for mapView preferences
  // Updates the bordersRoads overlay to internationalBoundaries
  await pgm.db.query(`
    UPDATE users
    SET site_preferences = jsonb_set(
      site_preferences,
      '{mapView,overlayLayers}', -- Path to the overlayLayers array
      (
        SELECT jsonb_agg(
          CASE
            WHEN value = 'bordersRoads' THEN 'internationalBoundaries' -- Replace bordersRoads with internationalBoundaries
            ELSE value
          END
        )
        FROM jsonb_array_elements_text(site_preferences->'mapView'->'overlayLayers') AS value
      ),
      false -- Do not create the key if it does not exist
    )
    WHERE site_preferences->'mapView'->'overlayLayers' @> '"bordersRoads"';
  `)
}

exports.down = async (pgm) => {
  // Revert internationalBoundaries back to bordersRoads if needed
  await pgm.db.query(`
    UPDATE users
    SET site_preferences = jsonb_set(
      site_preferences,
      '{mapView,overlayLayers}',
      (
        SELECT jsonb_agg(
          CASE
            WHEN value = 'internationalBoundaries' THEN 'bordersRoads'
            ELSE value
          END
        )
        FROM jsonb_array_elements_text(site_preferences->'mapView'->'overlayLayers') AS value
      ),
      false -- Do not create the key if it does not exist
    )
    WHERE site_preferences->'mapView'->'overlayLayers' @> '"internationalBoundaries"';
  `)

  // Delete any references to administrativeBoundaries or roads in the overlayLayers array
  // If the resulting array would be empty, be sure to leave an empty array instead of null
  await pgm.db.query(`
    UPDATE users
    SET site_preferences = jsonb_set(
      site_preferences,
      '{mapView,overlayLayers}',
      (
        SELECT COALESCE(jsonb_agg(value), '[]'::jsonb)
        FROM jsonb_array_elements_text(site_preferences->'mapView'->'overlayLayers') AS value
        WHERE value NOT IN ('administrativeBoundaries', 'roads')
      ),
      false
    )
    WHERE site_preferences->'mapView'->'overlayLayers' ?| array['administrativeBoundaries', 'roads'];
  `)
}
