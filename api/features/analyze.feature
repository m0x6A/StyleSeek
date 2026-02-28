Feature: Apparel and Accessories Analyzer API
  As a StyleSeek user
  I want to submit a photo of clothing or an accessory
  So that the system identifies the item and tells me where to purchase it

  Scenario: Analysing a jacket image returns structured results
    Given the Vision service is configured with valid credentials
    And I have a valid base64-encoded JPEG image
    And the Vision service identifies a jacket with high confidence
    When I send the image to the analyze endpoint
    Then the response status code is 200
    And the item name in the response is "Jacket"
    And the confidence score exceeds 0.9
    And the response body contains a description
    And the response body contains at least one colour

  Scenario: Image not matching apparel vocabulary falls back to first tag
    Given the Vision service is configured with valid credentials
    And I have a valid base64-encoded JPEG image
    And the Vision service returns only non-apparel tags
    When I send the image to the analyze endpoint
    Then the response status code is 200
    And the item name falls back to the highest-confidence tag

  Scenario: Missing image field in the request body returns 400
    Given the Vision service is configured with valid credentials
    When I send a POST request with no image field
    Then the response status code is 400
    And the error message contains "missing"

  Scenario: Azure Vision credentials are absent returns 500
    Given the Azure Vision credentials are absent
    And I have a valid base64-encoded JPEG image
    When I send the image to the analyze endpoint
    Then the response status code is 500
    And the error message contains "not configured"

  Scenario: Azure Vision API returns a server error returns 502
    Given the Vision service is configured with valid credentials
    And I have a valid base64-encoded JPEG image
    And the Vision API responds with a server error
    When I send the image to the analyze endpoint
    Then the response status code is 502
    And the error message contains "Azure AI Vision"

  Scenario: Network failure contacting Azure Vision returns 502
    Given the Vision service is configured with valid credentials
    And I have a valid base64-encoded JPEG image
    And the Vision API throws a network error
    When I send the image to the analyze endpoint
    Then the response status code is 502

  Scenario: CORS preflight returns 204
    Given the Vision service is configured with valid credentials
    When I send an OPTIONS preflight request
    Then the response status code is 204

  Scenario: Duplicate colours returned by the Vision API are deduplicated
    Given the Vision service is configured with valid credentials
    And I have a valid base64-encoded JPEG image
    And the Vision API returns the same colour multiple times
    When I send the image to the analyze endpoint
    Then the response status code is 200
    And each colour name appears only once in the response

  Scenario: Low-confidence tags are excluded from the response
    Given the Vision service is configured with valid credentials
    And I have a valid base64-encoded JPEG image
    And the Vision API returns tags with varying confidence scores
    When I send the image to the analyze endpoint
    Then the response status code is 200
    And no tag with confidence below 0.3 appears in the response
