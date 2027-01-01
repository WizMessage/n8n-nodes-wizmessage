# @wizmessage/n8n-nodes-wizmessage

This n8n community node connects your workflows to [WizMessage](https://wizmessage.com/), a team inbox and messaging platform for WhatsApp Business. You can send messages and approved templates from a workflow, and start one when a customer writes or when a message is delivered, read or refused.

You need an active Wiz Bot or Wiz Pro plan, a WhatsApp Business number connected to WizMessage, and an API key.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Trigger](#trigger) · [Examples](#examples) · [Good to know](#good-to-know) · [Compatibility](#compatibility) · [Support](#support)

## Installation

In n8n, open **Settings > Community Nodes**, choose **Install** and enter `@wizmessage/n8n-nodes-wizmessage`. The n8n documentation has a longer [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

1. In WizMessage, open **API Management** and choose **Connect your software**. Keys made for AI agents do not work here.
2. Copy the API key (`pk_live_...`) and the API secret (`sk_live_...`). WizMessage shows both once.
3. In n8n, create a **WizMessage API** credential and paste them. The node signs each request with the secret.
4. For the trigger, also fill in the webhook secret (`whsec_...`). See [Trigger](#trigger).

When you save, n8n checks the key with a read-only call. No message is sent.

A key belongs to one WhatsApp number. For a second number, make a second key and a second credential. Each operation needs the matching permission on the key, and WizMessage names the missing one if a call is refused.

## Operations

| Resource | Operation | What it does |
| --- | --- | --- |
| Message | Send Text | Sends a free-form text |
| | Send Template | Sends an approved template with your values |
| | Send Media | Sends a document, image, video or audio file from input data, a link or a media ID |
| | Send Buttons | Sends a text with up to three reply buttons |
| | Send List | Sends a text with a button that opens a list of choices |
| | Send Contact Card | Sends the name and number of a person or a company |
| | Send Reaction | Reacts to a message with an emoji |
| | Get | Looks up the delivery status of a message sent with this key |
| Media | Upload | Uploads a file and returns a media ID that works for 30 days |
| | Download | Downloads a file that a customer sent, or one you uploaded |
| Template | Get, Get Many | Reads templates with their language and status |
| Contact | Get Many | Lists the contacts of the WhatsApp number |

### Template variables

Pick the template and its language from the lists, then add one entry for each variable. Use the variable names of the template. If its places are numbered, the names are `body_1`, `body_2` and so on. Other parts have fixed names:

| Name | Part of the template |
| --- | --- |
| `header_1` | Variable in a text header |
| `header_media` | Image, video or document header: a public link or a media ID |
| `button_1_url_suffix` | Changing end of the link on the first button |
| `button_1_copy_code` | Offer code on the first button |

If you gave a variable your own name in API Management, use that name. An authentication template takes the code twice, in `body_1` and in `button_1_url_suffix`. For a location header, use **Additional Fields > Header Location**.

## Trigger

The **WizMessage Trigger** starts a workflow when a message is received, sent, delivered, read or failed, and when somebody reacts to a message. You enter its address in WizMessage by hand:

1. Add the trigger and copy its **production** webhook URL. WizMessage must be able to reach your n8n over https.
2. In WizMessage, open your API key in **API Management** and go to **Webhooks**. Paste the URL, choose the payload format **WizMessage (v1)** and tick the events you want.
3. WizMessage shows the webhook secret once. Copy it into the n8n credential.
4. In **Bot Settings**, set the bot of the number to **Webhook**. Messages and reactions from customers arrive only with this setting, and WizMessage's own bot then no longer answers on that number. Delivery reports arrive with any bot.
5. Publish the workflow.

To try it first, enter the **test** URL in WizMessage, let n8n listen for a test event and press **Send Test Webhook**. Put the production URL back afterwards. A published workflow ignores that test event.

The node checks the signature of every delivery and answers 401 if it does not match. It also ignores an event that arrives twice. If nothing arrives, look at the webhook log of the key in WizMessage, which shows the answer your n8n gave.

## Examples

**Answer a customer.** Import [examples/answer-a-message.json](examples/answer-a-message.json) and choose your credential in both nodes. It sends a fixed text to everyone who writes. The number comes from the trigger as `{{ $json.data.from }}`, and the text of the customer is in `{{ $json.data.message.text.body }}`.

**Send an order update.** After a node that delivers an order, add **WizMessage > Message > Send Template**. Set **To** to the phone number of the order, choose your template and language, and add the variables, for example `body_1` with the customer's name.

**Save a photo that a customer sent.** After the trigger, check that `{{ $json.data.message.type }}` is `image`. Then use **Media > Download** with the media ID `{{ $json.data.message.image.id }}`. The ID works for 7 days.

**Follow up when a message fails.** Put your order number into **Additional Fields > Reference** when you send. Start a second workflow with the event **Message Failed**. It carries the same value in `{{ $json.data.reference }}` and the reason in `{{ $json.data.error.message }}`.

## Good to know

- Everything except templates is delivered only within 24 hours of the customer's last message. WizMessage does not check this before it sends.
- This API does not check whether a contact unsubscribed. **Contact > Get Many** returns that in the field `unsubscribed`.
- Be careful with n8n's **Retry On Fail** on send operations. If an answer gets lost, the message may have been sent, and a retry sends it again.
- Write phone numbers with the country code. Spaces, and a missing plus sign, are fine.
- An answer to buttons or a list arrives as a text with the label. Your own ID of the button does not come back.
- A reaction can be replaced but not removed.

## Compatibility

Tested with n8n 2.50.24 on Node.js 24. The package has no runtime dependencies.

## Resources

- [WizMessage API documentation](https://wizmessage.com/developers)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## Development

```sh
npm install
npm test        # builds, then runs the unit tests; nothing is sent
npm run lint
npm run dev     # starts n8n with the node
```

## Support

Write to info@bethtechnologies.com and add the request ID from the error message. Never send a key or a secret.

## License and trademarks

[MIT](LICENSE.md). [NOTICE.md](NOTICE.md) says what the license does not cover.

WhatsApp and Meta are trademarks of Meta Platforms, Inc. or its affiliates. n8n and the other product names belong to their owners. All of them are used here only to say what the node works with.

WizMessage is a product of Beth Technologies. It is not made, sponsored or endorsed by Meta, WhatsApp, n8n or any other company named here. This repository contains no logos, images or documentation text of these companies. Trademark or copyright question: info@bethtechnologies.com.
