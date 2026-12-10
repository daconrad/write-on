// Sample document matching Jason Fried's Write_On demo video:
// "The Obvious, the Easy, and the Possible"

window.WRITE_ON_SAMPLE_DOC = {
  version: 1,
  blocks: [
    {
      id: 'b1',
      isHeading: true,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'alt',
              id: 'alt-title',
              scope: 'sentence',
              activeIndex: 0,
              options: [
                { text: 'The Obvious, the Easy, and the Possible', author: 'human' },
                { text: 'The Three Possibilities', author: 'human' },
                { text: 'The Clear, the Easy, the Achievable', author: 'human' }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'b2',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            { type: 'text', text: 'Much of the ' },
            {
              type: 'alt',
              id: 'alt-tension',
              scope: 'word',
              activeIndex: 0,
              options: [
                { text: 'tension', author: 'human' },
                { text: 'pressure', author: 'human' },
                { text: 'uncertainty', author: 'human' },
                { text: 'difficulty', author: 'human' },
                { text: 'struggle', author: 'ai' },
                { text: 'friction', author: 'ai' },
                { text: 'tough stuff', author: 'human' }
              ]
            },
            {
              type: 'text',
              text: ' in product development and interface design comes from trying to balance the obvious, the easy, and the possible. Figuring out which things go in which position is critical to fully understanding how to make something useful.'
            }
          ]
        }
      ]
    },
    {
      id: 'b3',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'alt',
              id: 'alt-obvious-q',
              scope: 'sentence',
              activeIndex: 0,
              options: [
                { text: "Shouldn't everything be obvious?", author: 'human' },
                { text: "Why isn't everything obvious?", author: 'human' },
                { text: "Can't we just make everything obvious?", author: 'ai' }
              ]
            },
            { type: 'text', text: " Unless you're making a product that just does one thing – like a " },
            {
              type: 'alt',
              id: 'alt-paperclip',
              scope: 'word',
              activeIndex: 0,
              options: [
                { text: 'paperclip', author: 'human' },
                { text: 'thumbtack', author: 'human' },
                { text: 'eraser', author: 'human' }
              ]
            },
            {
              type: 'text',
              text: " , for example – everything won't be obvious. You have to make tough calls about what needs to be obvious, what should be easy, and what should be possible. The more things something (a product, a feature, a screen, etc) does, the more calls you have to make."
            }
          ]
        }
      ]
    },
    {
      id: 'b4',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'text',
              text: "This isn't the same as prioritizing things. High, medium, low priority doesn't tell you enough about the problem. “What needs to be obvious?” is a better question to ask than “What's high priority?” Further, priority doesn't tell you anything about cost. And the first thing to internalize is that everything has a cost."
            }
          ]
        },
        {
          author: 'human',
          segments: [
            {
              type: 'text',
              text: "This isn't prioritizing. High, medium, low priority doesn't tell you enough. “What needs to be obvious?” beats “What's high priority?” Priority also says nothing about cost. And everything has a cost."
            }
          ]
        },
        {
          author: 'ai',
          segments: [
            {
              type: 'text',
              text: "Prioritization labels — high, medium, low — hide the real tradeoff. Asking “What needs to be obvious?” forces you to confront what every choice costs."
            }
          ]
        }
      ]
    },
    {
      id: 'b5',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'text',
              text: "Making something obvious has a cost. You can't make everything obvious because you have limited resources. I'm not talking money – although that may be part of it too. I'm primarily talking screen real estate, attention span, comprehension, etc."
            }
          ]
        }
      ]
    },
    {
      id: 'b6',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'text',
              text: "Making something obvious is expensive because it often means you have to make a whole bunch of other things less obvious. Obvious dominates and only one thing can truly dominate at a time. It may be worth it to make that one thing completely obvious, but it's still expensive."
            }
          ]
        }
      ]
    },
    {
      id: 'b7',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'text',
              text: "Obvious is all about always. The thing(s) people do all the time, the always stuff, should be obvious. The core, the epicenter, the essence of the product should be obvious."
            }
          ]
        }
      ]
    },
    {
      id: 'b8',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'text',
              text: "Beyond obvious, you'll find easy. The things that should be easy are the things that people do frequently, but not always. It all depends on your product, and your customer, but when you build a product you should know the difference between the things people do all the time and the things they do often. This can be hard, and will often lead to the most internal debates, but it's important to think deeply about the difference between always and often so you get this right."
            }
          ]
        }
      ]
    },
    {
      id: 'b9',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'text',
              text: "And finally are the things that are possible. These are things people do sometimes. Rarely, even. So they don't need to be front and center, but they need to be possible."
            }
          ]
        }
      ]
    },
    {
      id: 'b10',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'text',
              text: "Possible is usually the trickiest category because the realistic list of things that should be possible will often be significantly longer than the list of things that should be obvious or easy. That means that some things on the possible list might be better off off the list completely. Instead of making them possible, maybe not making them at all is the right call."
            }
          ]
        }
      ]
    },
    {
      id: 'b11',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'text',
              text: "Coming to know the difference between obvious, easy, and possible takes a lot of practice, deep thinking, critical analysis, and, often, debate. It's a constant learning process. It helps you figure out what really matters."
            }
          ]
        }
      ]
    },
    {
      id: 'b12',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [
            {
              type: 'text',
              text: "But once you're able to see the buckets clearly, and you begin to think about things in terms of obvious, easy, and possible instead of high, medium, and low priority, you're on your way to building better products."
            }
          ]
        }
      ]
    }
  ],
  overflow: [
    {
      id: 'ov1',
      text: "Possible is usually the trickiest category because the realistic list of things that should be possible will often be significantly longer than the list of things that should be obvious or easy."
    },
    {
      id: 'ov2',
      text: "It all depends on your product, and your customer, but when you build a product you should know the difference between the things people do all the time and the things they do often."
    },
    {
      id: 'ov3',
      text: "https://world.hey.com/jason/the-obvious-the-easy-and-the-possible-2e11a3fb"
    }
  ]
};

// Fix minor spacing before comma in b3
window.WRITE_ON_SAMPLE_DOC.blocks[2].paraVariants[0].segments[3].text =
  ", for example – everything won't be obvious. You have to make tough calls about what needs to be obvious, what should be easy, and what should be possible. The more things something (a product, a feature, a screen, etc) does, the more calls you have to make.";

window.WRITE_ON_BLANK_DOC = {
  version: 1,
  blocks: [
    {
      id: 'b1',
      isHeading: true,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [{ type: 'text', text: 'Untitled' }]
        }
      ]
    },
    {
      id: 'b2',
      isHeading: false,
      activeParaIndex: 0,
      paraVariants: [
        {
          author: 'human',
          segments: [{ type: 'text', text: 'Start writing here. Right-click any word, sentence, or paragraph to add alternatives, ghost it, or stash it in Overflow.' }]
        }
      ]
    }
  ],
  overflow: []
};
