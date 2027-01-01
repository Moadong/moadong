package moadong.fcm.payload.request;


public record StudentFcmTokenRotateRequest(
        String fcmToken, String previousAccessToken
) {
}
