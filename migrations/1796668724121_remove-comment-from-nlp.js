exports.shorthands = undefined

exports.up = (pgm) => {
  pgm.dropColumns('nlp_feedback', ['comment'])
}

exports.down = (pgm) => {
  pgm.addColumns('nlp_feedback', {
    comment: { type: 'text' }
  })
}
