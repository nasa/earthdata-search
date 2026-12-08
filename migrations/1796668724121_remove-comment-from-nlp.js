exports.shorthands = undefined

exports.up = (pgm) => {
  pgm.dropColumns('nlp_feedback', ['comment', 'other'])
}

exports.down = (pgm) => {
  pgm.addColumns('nlp_feedback', {
    comment: { type: 'text' },
    other: {
      type: 'boolean',
      default: false,
      notNull: true
    }
  })
}
